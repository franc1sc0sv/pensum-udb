// Ruta de grado · sincronización con el portal UDB.
// Recibe usuario y contraseña, inicia sesión en el portal, lee Pénsum y
// Expediente, Notas e Inscripción y devuelve solo el estado de cada materia,
// las notas finales recientes y lo inscrito. No guarda ni registra nada.

const ALLOWED = [/^https:\/\/franc1sc0sv\.github\.io$/, /^http:\/\/localhost(:\d+)?$/, /^http:\/\/127\.0\.0\.1(:\d+)?$/];
const LOGIN_PAGE = "https://admacad.udb.edu.sv/PortalWeb/";
const LOGIN_API = "https://admacad.udb.edu.sv/APILogin/api/Auth/StartIndex";
const PORTAL = "https://portal.udb.edu.sv/EstudiantesPlus/";
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36";
const CODE = /^[A-Z]{3}\d{3}$/;

class Jar {
  constructor() { this.c = {}; }
  store(url, res) {
    const host = new URL(url).hostname;
    for (const raw of res.headers.getSetCookie?.() || []) {
      const [pair, ...attrs] = raw.split(";");
      const i = pair.indexOf("=");
      const name = pair.slice(0, i).trim(), value = pair.slice(i + 1).trim();
      const dom = (attrs.find((a) => /^\s*domain=/i.test(a)) || "").split("=")[1]?.trim().replace(/^\./, "") || host;
      this.c[dom] = this.c[dom] || {};
      if (!value) delete this.c[dom][name]; else this.c[dom][name] = value;
    }
  }
  header(url) {
    const host = new URL(url).hostname;
    const out = [];
    for (const [dom, kv] of Object.entries(this.c)) {
      if (host === dom || host.endsWith("." + dom)) for (const [k, v] of Object.entries(kv)) out.push(`${k}=${v}`);
    }
    return out.join("; ");
  }
}

async function go(jar, url, init = {}, hops = 0) {
  const headers = new Headers(init.headers || {});
  headers.set("User-Agent", UA);
  const ck = jar.header(url);
  if (ck) headers.set("Cookie", ck);
  const res = await fetch(url, { ...init, headers, redirect: "manual" });
  jar.store(url, res);
  const loc = res.headers.get("Location");
  if (res.status >= 300 && res.status < 400 && loc && hops < 12) {
    return go(jar, new URL(loc, url).toString(), { method: "GET" }, hops + 1);
  }
  return { res, url };
}

const text = (html) => html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const attr = (tag, name) => (tag.match(new RegExp(`${name}\\s*=\\s*"([^"]*)"`, "i")) || [])[1];
const inputValue = (html, id) => {
  const tag = (html.match(new RegExp(`<input[^>]*id\\s*=\\s*"${id}"[^>]*>`, "i")) || [])[0];
  return tag ? attr(tag, "value") : null;
};

function parsePensum(html, put) {
  const m = inputValue(html, "materia"), e = inputValue(html, "estado");
  if (!m || !e) return 0;
  const s = e.split(",");
  let n = 0;
  m.split(",").forEach((c, i) => {
    c = c.trim(); const t = (s[i] || "").trim();
    if (t === "A") { put(c, "A"); n++; } else if (t === "I") { put(c, "C"); n++; }
  });
  return n || 1;
}

function parseExpediente(html, put) {
  let n = 0;
  for (const row of html.split(/<tr[\s>]/i).slice(1)) {
    const cells = row.split(/<\/t[dh]>/i).map((c) => text(c));
    const code = cells.find((c) => CODE.test(c));
    if (!code) continue;
    const low = cells.map((c) => c.toLowerCase());
    if (low.some((c) => /^equiv\.?\s*\(p\)/.test(c))) { put(code, "T"); n++; }
    else if (low.some((c) => /^(aprobad|equivalencia|convalidaci)/.test(c))) { put(code, "A"); n++; }
  }
  return n;
}

// Notas/Ver → { CODE: { nf, pass, mod } }
function parseNotas(html, mod, grades) {
  for (const row of html.split(/<tr[\s>]/i).slice(1)) {
    const cells = row.slice(row.indexOf(">") + 1).split(/<\/td>/i).map((c) => text(c));
    const code = cells.find((c) => CODE.test(c));
    if (!code) continue;
    const nf = parseFloat((cells[3] || "").replace(",", "."));
    const res = (cells[4] || "").toLowerCase();
    if (Number.isNaN(nf) && !res) continue;
    const pass = /reprob|retir/.test(res) ? false : /aprob/.test(res) ? true : nf >= 6;
    if (!grades[code] || grades[code].mod < mod) grades[code] = { nf: Number.isNaN(nf) ? null : nf, pass, mod, res: cells[4] || "" };
  }
}

// PreInscripcion/Ver → materias con «Inscrita» marcada.
function parseInscritas(html, mod, out) {
  for (const row of html.split(/<tr[\s>]/i).slice(1)) {
    const code = (row.match(/<td[^>]*>\s*([A-Z]{3}\d{3})\s*<\/td>/) || [])[1];
    if (!code) continue;
    const boxes = row.match(/<input[^>]*type="checkbox"[^>]*>/gi) || [];
    const inscrita = boxes[2] ? /\bchecked\b/i.test(boxes[2]) : false;
    const pre = boxes[1] ? /\bchecked\b/i.test(boxes[1]) : false;
    if (inscrita || pre) out.push({ code, mod, inscrita });
  }
}

// "02 2026" → 202602, para ordenar módulos.
const modKey = (m) => { const [n, y] = m.split(" "); return +y * 100 + +n; };

async function sync(usuario, password) {
  const jar = new Jar();
  const page = await go(jar, LOGIN_PAGE);
  const html = await page.res.text();
  const ip = (html.match(/IPOrigen:\s*'([^']*)'/) || [])[1] || "";
  const login = await go(jar, LOGIN_API, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8", Origin: "https://admacad.udb.edu.sv", Referer: LOGIN_PAGE },
    body: JSON.stringify({ Usuario: usuario, Password: password, IPOrigen: ip, UserAgent: UA }),
  });
  let result;
  try { result = await login.res.json(); } catch { throw new Error("El portal no respondió al iniciar sesión"); }
  if (!result?.success) return { ok: false, error: result?.message || "Usuario o contraseña incorrectos" };
  if (result.data?.url) await go(jar, new URL(result.data.url, LOGIN_PAGE).toString());

  const o = {}, W = { A: 3, T: 2, C: 1 };
  const put = (c, s) => { if (!o[c] || W[s] > W[o[c]]) o[c] = s; };
  const pen = await go(jar, PORTAL + "ESTPensum");
  const penHtml = await pen.res.text();
  if (/PortalWeb/i.test(pen.url) && !/ESTPensum/i.test(pen.url)) return { ok: false, error: "El portal no abrió la sesión" };
  const okP = parsePensum(penHtml, put);
  const exp = await go(jar, PORTAL + "Expediente");
  const okE = parseExpediente(await exp.res.text(), put);
  const uvPortal = parseFloat(inputValue(penHtml, "UVhide") || "") || null;

  // Notas e inscripción de los módulos recientes (todo de solo lectura).
  const grades = {}, inscritas = [];
  let okN = false, current = null;
  try {
    const notas = await (await go(jar, PORTAL + "Notas")).res.text();
    const tag = (notas.match(/<input[^>]*name="__RequestVerificationToken"[^>]*>/i) || [])[0];
    const token = tag ? attr(tag, "value") : "";
    current = (notas.match(/<option[^>]*selected[^>]*value="(\d{2} \d{4})"/i) || [])[1] || null;
    const mods = [...new Set([...notas.matchAll(/<option[^>]*value="(\d{2} \d{4})"/g)].map((m) => m[1]))]
      .sort((a, b) => modKey(b) - modKey(a)).slice(0, 4);
    const post = (path, mod) => go(jar, PORTAL + path, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8", "X-Requested-With": "XMLHttpRequest", __RequestVerificationToken: token },
      body: JSON.stringify({ modulo: mod }),
    }).then((r) => r.res.json()).catch(() => null);
    for (const mod of mods) {
      const [n, i] = await Promise.all([post("Notas/Ver", mod), post("PreInscripcion/Ver", mod)]);
      if (n?.success && n.viewNotasFinales) { parseNotas(n.viewNotasFinales, modKey(mod), grades); okN = true; }
      if (i?.success && i.viewAsesoria) parseInscritas(i.viewAsesoria, modKey(mod), inscritas);
    }
  } catch { /* notas opcionales */ }

  // Solo lo que sirve para proyectar: materias aún no aprobadas.
  for (const c of Object.keys(grades)) if (o[c] === "A") delete grades[c];
  const graded = new Set(Object.keys(grades));
  const ins = inscritas.filter((x) => o[x.code] !== "A" && !(graded.has(x.code) && grades[x.code].mod >= x.mod));
  return { ok: true, status: o, grades, inscritas: ins, uvPortal, current, read: { pensum: !!okP, expediente: okE > 0, notas: okN } };
}

function cors(origin) {
  const ok = origin && ALLOWED.some((r) => r.test(origin));
  return {
    "Access-Control-Allow-Origin": ok ? origin : "https://franc1sc0sv.github.io",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
    "Cache-Control": "no-store",
  };
}

export default {
  async fetch(req) {
    const origin = req.headers.get("Origin");
    const h = cors(origin);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
    const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...h, "Content-Type": "application/json" } });
    if (req.method !== "POST" || new URL(req.url).pathname !== "/sync") return reply({ ok: false, error: "Ruta no válida" }, 404);
    if (!origin || !ALLOWED.some((r) => r.test(origin))) return reply({ ok: false, error: "Origen no permitido" }, 403);
    let body;
    try { body = await req.json(); } catch { return reply({ ok: false, error: "Petición inválida" }, 400); }
    const { usuario, password } = body || {};
    if (!usuario || !password || usuario.length > 64 || password.length > 128) return reply({ ok: false, error: "Faltan usuario o contraseña" }, 400);
    try {
      return reply(await sync(String(usuario), String(password)));
    } catch (err) {
      return reply({ ok: false, error: err.message || "Error al leer el portal" }, 502);
    }
  },
};
