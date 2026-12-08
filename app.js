import { COURSES, TRACKS, TOTAL_COURSES, TOTAL_UV, PENSUM } from "./data.js";
import {
  BY_ID, UNLOCKS, ancestors, descendants, trackOf, requiredIds, sumUV, canTake,
  heights, plan, delayImpact, lowerBound, cycleLabel, ROMAN,
} from "./engine.js";

/* ───────── Estado persistente ───────── */
const KEY = "ruta-grado-icc-904-v1";
const STATUS_NAME = { P: "Pendiente", A: "Aprobada", C: "Cursando", T: "En trámite", D: "Disponible", X: "Fuera de tu ruta" };
const CYCLE = [undefined, "A", "C", "T"];

function defaultStart() {
  const d = new Date();
  return d.getMonth() >= 6 ? { year: d.getFullYear() + 1, term: 1 } : { year: d.getFullYear(), term: 2 };
}

const store = Object.assign(
  { status: {}, track: null, perCycle: 5, start: defaultStart(), assumeCursando: true, countTramite: true, nextPick: [], markMode: false },
  safeParse(localStorage.getItem(KEY))
);
function safeParse(s) { try { return JSON.parse(s) || {}; } catch { return {}; } }
function save() { localStorage.setItem(KEY, JSON.stringify(store)); }

const ui = { tab: "mapa", selected: null, hover: null, filter: null, query: "" };

/* ───────── Derivados ───────── */
const effTrack = () => store.track || TRACKS[0].id;
const required = () => requiredIds(effTrack());
const ids = (pred) => Object.keys(store.status).filter((id) => BY_ID[id] && pred(store.status[id]));

function doneNow() {
  return new Set(ids((s) => s === "A" || (s === "T" && store.countTramite)));
}
function doneForPlan() {
  const d = doneNow();
  if (store.assumeCursando) ids((s) => s === "C").forEach((id) => d.add(id));
  return d;
}

function displayStatus(id, done = doneNow(), uv = sumUV(done)) {
  const s = store.status[id];
  if (s) return s;
  const c = BY_ID[id];
  if (c.group && store.track && trackOf(id).id !== store.track) return "X";
  return canTake(id, done, uv) ? "D" : "P";
}

function computePlan() {
  const done = doneForPlan();
  const req = required();
  const uv = sumUV(done);
  const candidates = req.filter((id) => canTake(id, done, uv));
  const pick = store.nextPick.filter((id) => candidates.includes(id));
  const auto = plan({ done, required: req, perCycle: store.perCycle });
  const result = pick.length ? plan({ done, required: req, perCycle: store.perCycle, forced: pick }) : auto;
  const H = heights(req, done);
  const termOf = {};
  result.terms.forEach((t, i) => t.forEach((id) => (termOf[id] = i)));
  const crit = new Set(
    Object.keys(termOf).filter((id) => termOf[id] + H[id] === result.terms.length)
  );
  return { done, req, uv, candidates, pick, auto, result, H, termOf, crit };
}

/* ───────── Utilidades DOM ───────── */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 2600);
}

const tip = $("#tooltip");
function showTip(html, x, y) {
  tip.innerHTML = html; tip.hidden = false;
  const r = tip.getBoundingClientRect();
  tip.style.left = Math.min(window.innerWidth - r.width - 8, Math.max(8, x - r.width / 2)) + "px";
  tip.style.top = Math.max(8, y - r.height - 12) + "px";
}
const hideTip = () => (tip.hidden = true);

/* ───────── Libro de cifras ───────── */
function renderLedger(P) {
  const approved = ids((s) => s === "A").length;
  const tramite = ids((s) => s === "T").length;
  const cursando = ids((s) => s === "C").length;
  const uvA = approved * 4;
  const pct = (approved / TOTAL_COURSES) * 100;
  const pctT = ((approved + tramite) / TOTAL_COURSES) * 100;
  const n = P.result.terms.length;
  const remaining = P.req.filter((id) => !P.done.has(id)).length;
  const grad = n ? cycleLabel(store.start, n - 1) : "—";
  $("#ledger").innerHTML = `
    <div><div class="k">Aprobadas</div><div class="v">${approved}<small>/ ${TOTAL_COURSES}</small></div>
      <div class="bar"><i style="width:${pct}%"></i></div></div>
    <div><div class="k">UV ganadas</div><div class="v">${uvA}<small>/ ${TOTAL_UV}</small></div>
      <div class="bar"><i style="width:${(uvA / TOTAL_UV) * 100}%"></i></div></div>
    <div><div class="k">Avance</div><div class="v">${pct.toFixed(1)}<small>%</small></div>
      <div class="bar"><i class="cur" style="width:${pctT}%"></i><i style="width:${pct}%"></i></div></div>
    <div><div class="k">Cursando · trámite</div><div class="v">${cursando}<small>·</small>${tramite}</div></div>
    <div><div class="k">Ciclos restantes</div><div class="v">${remaining ? n : 0}<small>a ${store.perCycle}/ciclo</small></div></div>
    <div><div class="k">Graduación estimada</div><div class="v">${remaining ? grad : "¡Listo!"}</div></div>`;
}

/* ───────── Mapa ───────── */
const map = $("#map");
const edgesSvg = $("#edges");

function renderMap(P) {
  const done = doneNow();
  const uv = sumUV(done);
  $$(".col", map).forEach((n) => n.remove());
  const counts = { A: 0, C: 0, T: 0, D: 0, P: 0 };
  const frag = document.createDocumentFragment();
  for (let lvl = 1; lvl <= 10; lvl++) {
    const list = COURSES.filter((c) => c.level === lvl);
    const col = document.createElement("div");
    col.className = "col";
    const doneInCol = list.filter((c) => store.status[c.id] === "A").length;
    col.innerHTML = `<div class="col-head"><span class="roman">${ROMAN[lvl]}</span><span class="lbl">Ciclo</span><span class="cnt">${doneInCol}/${list.filter((c) => !c.group).length + (lvl >= 9 ? 1 : 0)}</span></div>`;
    for (const c of list) {
      const st = displayStatus(c.id, done, uv);
      if (counts[st] != null) counts[st]++;
      const crit = P.crit.has(c.id) && !["A", "T"].includes(st);
      const tags = [];
      if (crit) tags.push(`<span class="tag crit">Ruta crítica</span>`);
      if (c.group) tags.push(`<span class="tag elec">Electiva ${c.group}</span>`);
      if (c.uvReq && st !== "A") tags.push(`<span class="tag uvreq">${c.uvReq} UV</span>`);
      const stamp = { A: "Aprobada", C: "Cursando", T: "Trámite" }[st];
      const b = document.createElement("button");
      b.className = `course ${st}`;
      b.dataset.id = c.id;
      b.setAttribute("aria-label", `${c.id} ${c.name}, ${STATUS_NAME[st]}`);
      b.innerHTML = `<span class="top"><span class="code">${c.id}</span><span class="uv">${c.uv} UV</span></span>
        <span class="name">${esc(c.name)}</span>
        ${tags.length || stamp ? `<span class="meta">${tags.join("")}</span>` : ""}
        ${stamp ? `<span class="stamp">${stamp}</span>` : ""}`;
      col.appendChild(b);
    }
    frag.appendChild(col);
  }
  map.appendChild(frag);
  renderLegend(counts);
  applyHighlights();
  requestAnimationFrame(drawEdges);
}

function renderLegend(counts) {
  $("#legend").innerHTML = ["A", "C", "T", "D", "P"]
    .map((s) => `<button data-filter="${s}" aria-pressed="${ui.filter === s}"><span class="swatch ${s}"></span>${s === "P" ? "Bloqueada" : STATUS_NAME[s]} <span class="n">${counts[s]}</span></button>`)
    .join("");
}

function drawEdges() {
  const base = map.getBoundingClientRect();
  edgesSvg.setAttribute("viewBox", `0 0 ${base.width} ${base.height}`);
  const pos = {};
  $$(".course", map).forEach((el) => {
    const r = el.getBoundingClientRect();
    pos[el.dataset.id] = { l: r.left - base.left, r: r.right - base.left, y: r.top - base.top + r.height / 2 };
  });
  let html = "";
  for (const c of COURSES) {
    for (const from of c.req) {
      const a = pos[from], b = pos[c.id];
      if (!a || !b) continue;
      const g = Math.min(70, (b.l - a.r) / 2);
      html += `<path data-from="${from}" data-to="${c.id}" d="M${a.r},${a.y} C${a.r + g},${a.y} ${b.l - g},${b.y} ${b.l},${b.y}"/>`;
    }
  }
  edgesSvg.innerHTML = html;
  applyHighlights();
}

function applyHighlights() {
  const focus = ui.hover || ui.selected;
  map.classList.toggle("focus", !!focus);
  const anc = focus ? ancestors(focus) : new Set();
  const desc = focus ? descendants(focus) : new Set();
  const q = norm(ui.query.trim());
  const searching = !!q || !!ui.filter;
  map.classList.toggle("searching", searching && !focus);
  const done = doneNow(); const uv = sumUV(done);
  $$(".course", map).forEach((el) => {
    const id = el.dataset.id;
    el.classList.toggle("is-self", id === focus);
    el.classList.toggle("is-anc", anc.has(id));
    el.classList.toggle("is-desc", desc.has(id));
    el.classList.toggle("is-selected", id === ui.selected);
    let match = false;
    if (q) match = norm(id + " " + BY_ID[id].name).includes(q);
    else if (ui.filter) match = displayStatus(id, done, uv) === ui.filter;
    el.classList.toggle("is-match", searching && match);
  });
  $$("path", edgesSvg).forEach((p) => {
    const f = p.dataset.from, t = p.dataset.to;
    p.classList.toggle("e-req", !!focus && anc.has(f) && (t === focus || anc.has(t)));
    p.classList.toggle("e-open", !!focus && (f === focus || desc.has(f)) && desc.has(t));
  });
}

/* ───────── Panel de detalle ───────── */
function renderDetail(P) {
  const el = $("#detail");
  const id = ui.selected;
  el.classList.toggle("open", !!id);
  if (!id) {
    el.innerHTML = `<div class="empty"><h3>Elige una materia</h3>
      <p>Verás sus requisitos, lo que desbloquea, cuántos ciclos necesita como mínimo su cadena y en qué ciclo cae según tu plan.</p>
      <p>Para registrar tu avance rápido, activa <b>Marcar rápido</b>: cada clic pasa por <i>Aprobada → Cursando → En trámite → Pendiente</i>.</p>
      <p>O impórtalo directo del portal desde <b>III · Mi avance</b>.</p></div>`;
    return;
  }
  const c = BY_ID[id];
  const done = doneNow(); const uv = sumUV(done);
  const st = displayStatus(id, done, uv);
  const raw = store.status[id] || "P";
  const missing = c.req.filter((r) => !done.has(r));
  const ancPending = new Set();
  const walk = (x) => BY_ID[x].req.forEach((r) => { if (!done.has(r) && !ancPending.has(r)) { ancPending.add(r); walk(r); } });
  walk(id);
  const reqSet = new Set(P.req);
  const opens = [...descendants(id)].filter((d) => reqSet.has(d));
  const termIdx = P.termOf[id];
  const H = P.H[id];

  let line;
  if (st === "A") line = `<div class="verdict-line good">Aprobada. Cuenta para los requisitos de ${plural(UNLOCKS[id].length, "materia", "materias")}.</div>`;
  else if (st === "T") line = `<div class="verdict-line good">Equivalencia en trámite. ${store.countTramite ? "Se cuenta como aprobada." : "No se cuenta como aprobada (puedes cambiarlo en el planificador)."}</div>`;
  else if (st === "C") line = `<div class="verdict-line">La estás cursando este ciclo.</div>`;
  else if (st === "X") line = `<div class="verdict-line">Seminario de otra ruta. Elegiste <b>${TRACKS.find((t) => t.id === store.track).label}</b>.</div>`;
  else if (st === "D") line = `<div class="verdict-line good">Disponible: puedes inscribirla ya.${P.crit.has(id) ? " <b class='c-req'>Está en tu ruta crítica: si la pospones, te atrasas.</b>" : ""}</div>`;
  else {
    const why = [];
    if (missing.length) why.push(`te ${missing.length === 1 ? "falta" : "faltan"} ${missing.map((m) => `<b>${m}</b>`).join(", ")}`);
    if (c.uvReq && uv < c.uvReq) why.push(`necesitas <b>${c.uvReq} UV</b> y llevas ${uv}`);
    line = `<div class="verdict-line bad">Bloqueada: ${why.join("; ")}.</div>`;
  }

  const reqList = c.req.length
    ? c.req.map((r) => {
        const s = store.status[r];
        const mk = done.has(r) ? `<span class="mark ok">✓</span>` : s === "C" ? `<span class="mark cur">◐</span>` : `<span class="mark no">✕</span>`;
        return `<li>${mk}<a data-go="${r}"><span class="code">${r}</span> ${esc(BY_ID[r].name)}</a></li>`;
      }).join("")
    : `<li><span class="mark ok">✓</span>${c.uvReq ? "Solo pide unidades valorativas" : "Bachillerato: sin prerrequisitos"}</li>`;

  const unlockList = UNLOCKS[id].length
    ? UNLOCKS[id].map((u) => {
        const other = BY_ID[u].req.filter((r) => r !== id && !done.has(r));
        const note = done.has(u) ? "ya aprobada" : other.length ? `también pide ${other.join(", ")}` : "se libera al aprobar esta";
        return `<li><span class="mark" style="color:var(--open)">→</span><a data-go="${u}"><span class="code">${u}</span> ${esc(BY_ID[u].name)} <span class="muted">· ${note}</span></a></li>`;
      }).join("")
    : `<li><span class="mark">·</span>No es requisito de ninguna materia</li>`;

  const uvBlock = c.uvReq
    ? `<div class="dsec note"><h4>Unidades valorativas</h4><div class="meter"><i style="width:${Math.min(100, (uv / c.uvReq) * 100)}%"></i></div>
       <p class="dnote">${uv} de ${c.uvReq} UV aprobadas${uv < c.uvReq ? `: te faltan ${Math.ceil((c.uvReq - uv) / 4)} materias más.` : "."}</p></div>`
    : "";

  const elecBlock = c.group
    ? `<div class="dsec note"><h4>Seminario electivo</h4><p class="dnote">Del grupo <b>${c.group}</b> se cursa uno solo. Esta pertenece a la ruta <b>${trackOf(id).label}</b> (${trackOf(id).pair.join(" → ")}).</p>
       <div class="btn-row"><button class="btn ${store.track === trackOf(id).id ? "" : "ghost"}" data-track="${trackOf(id).id}">${store.track === trackOf(id).id ? "Ruta elegida ✓" : "Elegir esta ruta"}</button></div></div>`
    : "";

  el.innerHTML = `
    <div class="eyebrow"><span>Ciclo ${ROMAN[c.level]} · ${c.uv} UV · ${c.id}</span><button class="close" data-close aria-label="Cerrar">✕</button></div>
    <h3 class="title">${esc(c.name)}</h3>
    <div class="seg" role="group" aria-label="Estado">
      ${["P", "A", "C", "T"].map((s) => `<button data-s="${s}" aria-pressed="${raw === s}">${STATUS_NAME[s]}</button>`).join("")}
    </div>
    ${line}
    <div class="facts" style="margin-top:14px">
      <div><div class="k">Abre en cadena</div><div class="v">${opens.length} <small>materias</small></div></div>
      <div><div class="k">Requisitos pendientes</div><div class="v">${ancPending.size} <small>en total</small></div></div>
      <div><div class="k">Cadena mínima</div><div class="v">${H ? `${H} <small>${H === 1 ? "ciclo" : "ciclos"}</small>` : "—"}</div></div>
      <div><div class="k">En tu plan</div><div class="v">${termIdx != null ? `<small>Ciclo</small> ${cycleLabel(store.start, termIdx)}` : st === "C" ? "<small>Este ciclo</small>" : "—"}</div></div>
    </div>
    <div class="dsec req"><h4>Te pide</h4><ul class="dlist">${reqList}</ul></div>
    <div class="dsec open"><h4>Desbloquea</h4><ul class="dlist">${unlockList}</ul></div>
    ${uvBlock}${elecBlock}
    ${H ? `<p class="fine" style="margin-top:14px">«Cadena mínima» es cuántos ciclos seguidos necesitas, como mínimo, para terminar esta materia y todo lo que depende de ella.</p>` : ""}`;
}

/* ───────── Planificador ───────── */
function renderPlanner(P) {
  // Carga
  $("#load-picker").innerHTML = Array.from({ length: 8 }, (_, i) => i + 1)
    .map((k) => `<button data-load="${k}" aria-pressed="${store.perCycle === k}">${k}</button>`).join("");
  $("#start-term").value = String(store.start.term);
  $("#start-year").value = store.start.year;
  $("#opt-cursando").checked = store.assumeCursando;
  $("#opt-tramite").checked = store.countTramite;
  $("#track-picker").innerHTML = TRACKS.map((t) => `
    <label><input type="radio" name="track" value="${t.id}" ${store.track === t.id ? "checked" : ""}/>
      <span>${t.label}<small>${t.pair.join(" → ")}</small></span></label>`).join("") +
    (store.track ? "" : `<p class="fine" style="margin:2px 0 0">Aún no eliges. Para calcular se asume la primera; da igual cuál, todas duran lo mismo.</p>`);

  renderLoadChart(P);

  // Veredicto
  const remaining = P.req.filter((id) => !P.done.has(id));
  const n = P.result.terms.length;
  const lb = lowerBound(P.req, P.done, store.perCycle);
  const maxChain = Math.max(0, ...Object.values(P.H));
  const cursandoN = ids((s) => s === "C").length;
  let extra = "";
  if (P.pick.length) {
    const d = n - P.auto.terms.length;
    extra = d > 0 ? `<p class="warn">Con tu selección para el próximo ciclo te atrasas <b>+${plural(d, "ciclo", "ciclos")}</b> frente a la sugerencia.</p>`
      : `<p>Tu selección para el próximo ciclo no atrasa la graduación.</p>`;
  }
  if (!remaining.length) {
    $("#verdict").innerHTML = `<div><div class="big">0</div><div class="big-lbl">ciclos</div></div><div><h3>Pénsum completo.</h3><p>Según lo que marcaste, ya cubriste las 44 materias. Te quedan los requisitos de graduación del expediente.</p></div>`;
  } else {
    $("#verdict").innerHTML = `
      <div><div class="big">${n}</div><div class="big-lbl">${n === 1 ? "ciclo restante" : "ciclos restantes"}</div></div>
      <div>
        <h3>Terminarías en el ciclo ${cycleLabel(store.start, n - 1)}</h3>
        <p>Te faltan <b>${plural(remaining.length, "materia", "materias")}</b> (${remaining.length * 4} UV). Llevando <b>${store.perCycle} por ciclo</b> desde el ${cycleLabel(store.start, 0)}.</p>
        <p>Mínimo posible con esa carga: <b>${plural(lb, "ciclo", "ciclos")}</b>. La cadena de requisitos más larga que te queda es de ${plural(maxChain, "ciclo", "ciclos")}${maxChain >= Math.ceil(remaining.length / store.perCycle) ? ", así que llevar más materias por ciclo ya no te adelanta" : ""}.</p>
        ${cursandoN && store.assumeCursando ? `<p>Se dan por aprobadas las ${plural(cursandoN, "materia", "materias")} que cursas ahora.</p>` : ""}
        ${extra}
        ${P.result.stuck.length ? `<p class="warn">No se puede avanzar con: ${P.result.stuck.join(", ")}. Revisa los estados marcados.</p>` : ""}
      </div>`;
  }

  // Selector del próximo ciclo
  const sug = new Set(P.auto.terms[0] || []);
  const impact = delayImpact({ done: P.done, required: P.req, perCycle: store.perCycle, candidates: P.candidates });
  const reqSet = new Set(P.req);
  const sorted = [...P.candidates].sort((a, b) => (impact[b] - impact[a]) || (sug.has(b) - sug.has(a)) || (P.H[b] - P.H[a]) || a.localeCompare(b));
  $("#picker").innerHTML = sorted.length ? sorted.map((id) => {
    const c = BY_ID[id];
    const opens = [...descendants(id)].filter((d) => reqSet.has(d) && !P.done.has(d)).length;
    const tags = [];
    if (impact[id] > 0) tags.push(`<span class="tag crit">Crítica · posponer +${impact[id]}</span>`);
    if (sug.has(id)) tags.push(`<span class="tag sug">Sugerida</span>`);
    if (opens) tags.push(`<span class="tag open">Abre ${opens}</span>`);
    tags.push(`<span class="tag lvl">Ciclo ${ROMAN[c.level]}</span>`);
    if (store.status[id] === "C") tags.push(`<span class="tag elec">Cursando</span>`);
    return `<label class="pick"><input type="checkbox" value="${id}" ${P.pick.includes(id) ? "checked" : ""}/>
      <span class="pname"><span class="code">${id}</span>${esc(c.name)}</span>
      <span class="pmeta">${tags.join("")}</span></label>`;
  }).join("") : `<p class="empty-note">No hay materias disponibles con lo que marcaste.</p>`;
  const cnt = P.pick.length;
  const counter = $("#pick-counter");
  counter.textContent = cnt ? `${cnt} elegidas · ${cnt * 4}/32 UV` : `Sugerencia: ${sug.size} materias`;
  counter.classList.toggle("over", cnt > 8);

  // Línea de tiempo
  $("#timeline").innerHTML = P.result.terms.map((t, i) => {
    const manual = i === 0 && P.pick.length;
    const last = i === P.result.terms.length - 1;
    return `<div class="term ${manual ? "manual" : ""} ${last ? "grad" : ""}">
      <div class="term-head"><div class="n">${manual ? "Tu selección" : `Ciclo ${i + 1} de ${P.result.terms.length}`}</div>
        <div class="lbl">${cycleLabel(store.start, i)}</div><div class="uv">${plural(t.length, "materia", "materias")} · ${t.length * 4} UV</div></div>
      ${t.length ? t.map((id) => `<button class="chip ${P.crit.has(id) ? "crit" : ""}" data-go="${id}"><span class="code">${id}${P.crit.has(id) ? " · crítica" : ""}</span>${esc(BY_ID[id].name)}</button>`).join("") : `<p class="empty-note">Nada disponible: este ciclo se pierde.</p>`}
    </div>`;
  }).join("") || `<p class="empty-note">No queda nada por planificar.</p>`;
}

function renderLoadChart(P) {
  const data = Array.from({ length: 8 }, (_, i) => {
    const k = i + 1;
    return { k, n: plan({ done: P.done, required: P.req, perCycle: k }).terms.length };
  });
  const W = 290, H = 150, padL = 4, padB = 22, padT = 20;
  const max = Math.max(1, ...data.map((d) => d.n));
  const bw = (W - padL) / data.length;
  const y = (v) => padT + (H - padB - padT) * (1 - v / max);
  const bars = data.map((d, i) => {
    const x = padL + i * bw + 5, w = bw - 10, top = y(d.n), h = H - padB - top;
    const r = Math.min(4, w / 2, h);
    const path = h > 0 ? `M${x},${H - padB} V${top + r} Q${x},${top} ${x + r},${top} H${x + w - r} Q${x + w},${top} ${x + w},${top + r} V${H - padB} Z` : "";
    return `<g data-k="${d.k}" data-n="${d.n}">
      <rect class="hit" x="${padL + i * bw}" y="0" width="${bw}" height="${H}"/>
      <path class="bar ${d.k === store.perCycle ? "sel" : ""}" d="${path}"/>
      <text class="val" x="${x + w / 2}" y="${top - 5}" text-anchor="middle">${d.n}</text>
      <text x="${x + w / 2}" y="${H - 6}" text-anchor="middle">${d.k}</text></g>`;
  }).join("");
  $("#load-chart").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Ciclos restantes según materias por ciclo">
    <line class="axis" x1="0" x2="${W}" y1="${H - padB}" y2="${H - padB}"/>${bars}</svg>
    <div class="chart-caption">Eje inferior: materias por ciclo. Barras: ciclos que te faltarían. Toca una barra para usar esa carga.</div>`;
}

/* ───────── Pestañas ───────── */
function setTab(tab) {
  ui.tab = tab;
  $$(".tabs button").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === tab));
  $$(".panel").forEach((p) => (p.hidden = p.id !== "tab-" + tab));
  if (tab === "mapa") requestAnimationFrame(drawEdges);
}

/* ───────── Render general ───────── */
function render() {
  const P = computePlan();
  renderLedger(P);
  renderMap(P);
  renderDetail(P);
  renderPlanner(P);
  renderSummary();
}

function renderSummary() {
  const rows = ["A", "C", "T"].map((s) => {
    const list = ids((x) => x === s);
    return `<div class="row"><span class="swatch ${s}"></span><span>${STATUS_NAME[s]}<br><span class="fine">${list.join(", ") || "—"}</span></span><b>${list.length}</b></div>`;
  });
  $("#summary").innerHTML = rows.join("");
}

/* ───────── Acciones ───────── */
function setStatus(id, s) {
  if (!s || s === "P") delete store.status[id];
  else store.status[id] = s;
  const t = trackOf(id);
  if (t && s && s !== "P") store.track = t.id;
  save(); render();
}

function select(id, { scroll = false } = {}) {
  ui.selected = id;
  if (ui.tab !== "mapa") setTab("mapa");
  render();
  if (scroll && id) {
    const el = $(`.course[data-id="${id}"]`, map);
    el?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    el?.classList.add("flash");
  }
}

// Mapa
map.addEventListener("click", (e) => {
  const card = e.target.closest(".course");
  if (!card) return;
  const id = card.dataset.id;
  if (store.markMode) {
    const cur = store.status[id];
    const next = CYCLE[(CYCLE.indexOf(cur) + 1) % CYCLE.length];
    ui.selected = id;
    setStatus(id, next);
    toast(`${id}: ${STATUS_NAME[next || "P"]}`);
  } else {
    select(ui.selected === id ? null : id);
  }
});
map.addEventListener("mouseover", (e) => {
  const card = e.target.closest(".course");
  const id = card?.dataset.id || null;
  if (id !== ui.hover) { ui.hover = id; applyHighlights(); }
});
map.addEventListener("mouseleave", () => { ui.hover = null; applyHighlights(); });

$("#legend").addEventListener("click", (e) => {
  const b = e.target.closest("[data-filter]");
  if (!b) return;
  ui.filter = ui.filter === b.dataset.filter ? null : b.dataset.filter;
  ui.query = ""; $("#search").value = "";
  $$("#legend button").forEach((x) => x.setAttribute("aria-pressed", x.dataset.filter === ui.filter));
  applyHighlights();
});
$("#search").addEventListener("input", (e) => {
  ui.query = e.target.value; ui.filter = null;
  $$("#legend button").forEach((x) => x.setAttribute("aria-pressed", "false"));
  applyHighlights();
  const first = $(".course.is-match", map);
  first?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
});
$("#search").addEventListener("keydown", (e) => {
  if (e.key === "Enter") { const f = $(".course.is-match", map); if (f) select(f.dataset.id, { scroll: true }); }
});
$("#mark-mode").checked = store.markMode;
$("#mark-mode").addEventListener("change", (e) => {
  store.markMode = e.target.checked; save();
  toast(store.markMode ? "Marcar rápido: cada clic cambia el estado" : "Marcar rápido desactivado");
});

// Detalle
$("#detail").addEventListener("click", (e) => {
  const s = e.target.closest("[data-s]");
  if (s) return setStatus(ui.selected, s.dataset.s);
  const go = e.target.closest("[data-go]");
  if (go) return select(go.dataset.go, { scroll: true });
  const tr = e.target.closest("[data-track]");
  if (tr) { store.track = tr.dataset.track; store.nextPick = []; save(); return render(); }
  if (e.target.closest("[data-close]")) select(null);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && ui.selected) select(null);
});

// Pestañas
$(".tabs").addEventListener("click", (e) => {
  const b = e.target.closest("[data-tab]");
  if (b) setTab(b.dataset.tab);
});

// Planificador
$("#load-picker").addEventListener("click", (e) => {
  const b = e.target.closest("[data-load]");
  if (b) { store.perCycle = +b.dataset.load; save(); render(); }
});
$("#load-chart").addEventListener("click", (e) => {
  const g = e.target.closest("[data-k]");
  if (g) { store.perCycle = +g.dataset.k; save(); render(); }
});
$("#load-chart").addEventListener("mousemove", (e) => {
  const g = e.target.closest("[data-k]");
  if (!g) return hideTip();
  const k = +g.dataset.k, n = +g.dataset.n;
  showTip(`<b>${k} ${k === 1 ? "materia" : "materias"} por ciclo</b><br>${n} ${n === 1 ? "ciclo" : "ciclos"} · terminarías en ${n ? cycleLabel(store.start, n - 1) : "—"}`, e.clientX, e.clientY);
});
$("#load-chart").addEventListener("mouseleave", hideTip);
$("#start-term").addEventListener("change", (e) => { store.start.term = +e.target.value; save(); render(); });
$("#start-year").addEventListener("change", (e) => {
  const y = +e.target.value;
  if (y >= 2020 && y <= 2040) { store.start.year = y; save(); render(); }
});
$("#opt-cursando").addEventListener("change", (e) => { store.assumeCursando = e.target.checked; store.nextPick = []; save(); render(); });
$("#opt-tramite").addEventListener("change", (e) => { store.countTramite = e.target.checked; store.nextPick = []; save(); render(); });
$("#track-picker").addEventListener("change", (e) => { store.track = e.target.value; store.nextPick = []; save(); render(); });
$("#picker").addEventListener("change", (e) => {
  if (e.target.type !== "checkbox") return;
  const id = e.target.value;
  const set = new Set(store.nextPick);
  if (e.target.checked) {
    if (set.size >= 8) { e.target.checked = false; return toast("Máximo 32 UV (8 materias) por ciclo"); }
    set.add(id);
  } else set.delete(id);
  store.nextPick = [...set]; save(); render();
});
$("#pick-suggest").addEventListener("click", () => {
  const P = computePlan();
  store.nextPick = [...(P.auto.terms[0] || [])]; save(); render();
});
$("#pick-clear").addEventListener("click", () => { store.nextPick = []; save(); render(); });
$("#timeline").addEventListener("click", (e) => {
  const go = e.target.closest("[data-go]");
  if (go) select(go.dataset.go, { scroll: true });
});
$("#timeline").addEventListener("mousemove", (e) => {
  const go = e.target.closest("[data-go]");
  if (!go) return hideTip();
  const id = go.dataset.go;
  const missing = BY_ID[id].req;
  showTip(`<b>${id}</b> · ${esc(BY_ID[id].name)}<br>${missing.length ? "Pide: " + missing.join(", ") : "Sin prerrequisitos de materia"}<br>Clic para verla en el mapa`, e.clientX, e.clientY);
});
$("#timeline").addEventListener("mouseleave", hideTip);

/* ───────── Importar / compartir ───────── */
const SITE = location.origin + location.pathname;
const extractor = `const m=document.getElementById('materia'),e=document.getElementById('estado');if(!m||!e){alert('Abre la página Pénsum del portal UDB (EstudiantesPlus → Pénsum) y vuelve a intentarlo.')}else{const a=m.value.split(','),s=e.value.split(','),o=[];a.forEach((c,i)=>{const t=(s[i]||'').trim();if(t==='A')o.push(c.trim()+'.A');else if(t==='I')o.push(c.trim()+'.C')});const u='${SITE}#import='+o.join(',');console.log(u);window.open(u,'_blank')}`;
$("#bookmarklet").href = "javascript:(()=>{" + extractor + "})()";
$("#bookmarklet").addEventListener("click", (e) => { e.preventDefault(); toast("Arrástralo a tu barra de marcadores y úsalo en el portal"); });
$("#console-snippet").textContent = extractor;
$("#copy-snippet").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(extractor); toast("Código copiado"); } catch { toast("No se pudo copiar; selecciónalo a mano"); }
});

function encodeProgress() {
  const parts = Object.entries(store.status).map(([id, s]) => `${id}.${s}`);
  return `#import=${parts.join(",")}${store.track ? `&ruta=${store.track}` : ""}`;
}
$("#copy-link").addEventListener("click", async () => {
  const url = SITE + encodeProgress();
  try { await navigator.clipboard.writeText(url); toast("Enlace copiado: ábrelo en otro dispositivo"); } catch { prompt("Copia este enlace:", url); }
});
$("#reset").addEventListener("click", () => {
  if (!confirm("¿Borrar todo tu avance guardado en este navegador?")) return;
  store.status = {}; store.track = null; store.nextPick = []; save(); ui.selected = null; render(); toast("Avance borrado");
});

function readImport() {
  const h = new URLSearchParams(location.hash.slice(1));
  const raw = h.get("import");
  if (raw == null) return;
  const status = {};
  for (const part of raw.split(",")) {
    const [id, s] = part.split(".");
    if (BY_ID[id] && ["A", "C", "T"].includes(s)) status[id] = s;
  }
  const ruta = TRACKS.find((t) => t.id === h.get("ruta"))?.id || null;
  history.replaceState(null, "", location.pathname + location.search);
  const n = Object.keys(status).length;
  const banner = $("#import-banner");
  if (!n) { toast("El enlace no trae materias de esta carrera"); return; }
  const cnt = (x) => Object.values(status).filter((s) => s === x).length;
  banner.innerHTML = `<span>Se encontró un avance: <b>${cnt("A")} aprobadas</b>, <b>${cnt("C")} cursando</b>${cnt("T") ? `, <b>${cnt("T")} en trámite</b>` : ""}. ¿Reemplazar lo que tienes guardado?</span>
    <button class="btn" data-apply>Aplicar</button><button class="btn ghost" data-dismiss>Descartar</button>`;
  banner.hidden = false;
  banner.onclick = (e) => {
    if (e.target.closest("[data-apply]")) {
      const keepT = Object.fromEntries(Object.entries(store.status).filter(([id, s]) => s === "T" && !status[id]));
      store.status = { ...keepT, ...status };
      const elect = Object.keys(store.status).map(trackOf).find(Boolean);
      store.track = ruta || elect?.id || store.track;
      store.nextPick = [];
      save(); render(); toast("Avance importado");
      banner.hidden = true;
    } else if (e.target.closest("[data-dismiss]")) banner.hidden = true;
  };
}

/* ───────── Inicio ───────── */
window.addEventListener("resize", () => { clearTimeout(drawEdges.t); drawEdges.t = setTimeout(drawEdges, 120); });
window.addEventListener("hashchange", readImport);
document.title = `Ruta de grado · ${PENSUM.carrera} · UDB`;
readImport();
render();
document.fonts?.ready.then(drawEdges);
