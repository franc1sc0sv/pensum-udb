// Ruta de grado · sincronización con el portal UDB.
// Recibe usuario y contraseña, inicia sesión en el portal, lee Pénsum y
// Expediente y devuelve solo el estado de cada materia. No guarda ni registra nada.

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
  return { ok: true, status: o, read: { pensum: !!okP, expediente: okE > 0 } };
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
