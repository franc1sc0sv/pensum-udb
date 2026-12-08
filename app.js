import { COURSES, TRACKS } from "./data.js?v=202612081414";
import {
  BY_ID, UNLOCKS, ancestors, descendants, trackOf, requiredIds, sumUV, canTake,
  heights, plan, delayImpact, cycleLabel, ROMAN, activate,
} from "./engine.js?v=202612081414";

/* ───────── Estado ───────── */
const KEY = "ruta-grado-icc-904-v1";
const NAME = { P: "Pendiente", A: "Aprobada", C: "Cursando", T: "Equiv. (P)", D: "Disponible", X: "Otra ruta" };
const ICON = { A: "✓", C: "◐", T: "⧗", D: "●" };
const COLOR = { P: "var(--ink)", A: "var(--ok)", C: "var(--cur)", T: "var(--tra)" };
const CYCLE = [undefined, "A", "C", "T"];
const SHORT = { SGC: "Conocimiento", SSI: "Seguridad", STI: "Gobierno TI" };

// Dos ciclos por año (01 y 02). Arranca en el siguiente.
const defaultStart = () => {
  const d = new Date();
  return d.getMonth() >= 6 ? { year: d.getFullYear() + 1, term: 1 } : { year: d.getFullYear(), term: 2 };
};
const store = Object.assign(
  { status: {}, track: null, perCycle: 5, start: defaultStart(), assumeCursando: true, nextPick: [], markMode: false,
    grades: {}, inscritas: [], uvRule: "portal", startManual: false },
  (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })()
);
if (store.start.term > 2) store.start = { year: store.start.year + 1, term: 1 };
const save = () => localStorage.setItem(KEY, JSON.stringify(store));
const ui = { tab: "mapa", selected: null, hover: null, filter: null, query: "", sig: {} };

/* ───────── Derivados ───────── */
const ids = (pred) => Object.keys(store.status).filter((id) => BY_ID[id] && pred(store.status[id]));
const required = () => requiredIds(store.track || TRACKS[0].id);
const equivIds = () => ids((s) => s === "T");
function doneNow() {
  const d = new Set(ids((s) => s === "A"));
  activate(d, new Set(equivIds()));
  return d;
}
// Notas del portal: si ya hay nota manda la nota; si no, el interruptor.
const gradeOf = (id) => store.grades?.[id] || null;
const passes = (id) => { const g = gradeOf(id); return g ? g.pass : store.assumeCursando; };
function doneForPlan() {
  const d = new Set(Object.keys(store.status).filter((id) => BY_ID[id] && (store.status[id] === "A" || (store.status[id] === "C" && passes(id)))));
  activate(d, new Set(equivIds()));
  return d;
}
// Regla UV del portal para seminarios: UV ganadas + UV de lo aprobado (las cuenta dos veces).
const uvFactor = () => (store.uvRule === "strict" ? 1 : 2);
// Inscritas o preinscritas para el próximo módulo: van fijas en el primer ciclo.
const fixedIds = (done) => [...new Set((store.inscritas || []).map((x) => x.code))]
  .filter((id) => BY_ID[id] && !done.has(id) && store.status[id] !== "C" && store.status[id] !== "A");
function statusOf(id, done, uv) {
  const s = store.status[id];
  if (s) return s;
  if (BY_ID[id].group && store.track && trackOf(id).id !== store.track) return "X";
  return canTake(id, done, uv) ? "D" : "P";
}
function compute() {
  const done = doneForPlan();
  const req = required();
  const uv = sumUV(done);
  const f = uvFactor();
  const equiv = equivIds().filter((id) => !done.has(id));
  const eqSet = new Set(equiv);
  const candidates = req.filter((id) => !eqSet.has(id) && canTake(id, done, uv * f));
  const fixed = fixedIds(done).filter((id) => candidates.includes(id));
  const pick = store.nextPick.filter((id) => candidates.includes(id) && !fixed.includes(id));
  const opts = { done, required: req, perCycle: store.perCycle, equiv, fixed, uvFactor: f };
  const auto = plan(opts);
  const result = pick.length ? plan({ ...opts, forced: [...fixed, ...pick] }) : auto;
  const H = heights(req, done, eqSet);
  const termOf = {}, activeAt = {};
  result.terms.forEach((t, i) => t.forEach((id) => (termOf[id] = i)));
  result.activations.forEach((t, i) => t.forEach((id) => (activeAt[id] = i + 1)));
  const crit = new Set(Object.keys(termOf).filter((id) => termOf[id] + H[id] === result.terms.length));
  const remaining = req.filter((id) => !done.has(id) && !eqSet.has(id));
  const now = doneNow();
  return { done, req, uv, uvEff: uv * f, f, equiv, candidates, fixed, pick, auto, result, H, termOf, activeAt, crit, now, uvNow: sumUV(now) * f, remaining };
}

/* ───────── Utilidades ───────── */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function countTo(el, to) {
  const from = parseFloat(el.dataset.v ?? el.textContent) || 0;
  el.dataset.v = to;
  if (from === to) { el.textContent = to; return; }
  const t0 = performance.now(), dur = 650;
  const step = (t) => {
    const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
    el.textContent = Math.round(from + (to - from) * e);
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function swapText(el, text) {
  if (el.textContent === text) return;
  el.animate([{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 420, easing: "cubic-bezier(.2,.8,.2,1)" });
  el.textContent = text;
}
function replay(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg; t.classList.add("show");
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 2000);
}
const tip = $("#tooltip");
function showTip(html, x, y) {
  tip.innerHTML = html; tip.hidden = false;
  const r = tip.getBoundingClientRect();
  tip.style.left = Math.min(innerWidth - r.width - 8, Math.max(8, x - r.width / 2)) + "px";
  tip.style.top = Math.max(8, y - r.height - 14) + "px";
}
const hideTip = () => (tip.hidden = true);

/* ───────── Cabecera y tira ───────── */
function renderHead(P) {
  countTo($("#st-done"), P.now.size);
  const n = P.remaining.length ? P.result.terms.length : 0;
  countTo($("#st-left"), n);
  swapText($("#st-grad"), n ? cycleLabel(store.start, n - 1) : "¡Listo!");

  const strip = $("#strip");
  const order = [...P.req].sort((a, b) => BY_ID[a].level - BY_ID[b].level);
  if (strip.children.length !== order.length) strip.innerHTML = order.map((_, i) => `<i style="--i:${i}"></i>`).join("");
  [...strip.children].forEach((el, i) => {
    el.dataset.id = order[i];
    el.className = statusOf(order[i], P.now, P.uvNow);
  });
}
$("#strip").addEventListener("mousemove", (e) => {
  const id = e.target.dataset?.id;
  if (!id) return hideTip();
  showTip(`<b>${id}</b><br>${esc(BY_ID[id].name)}`, e.clientX, e.target.getBoundingClientRect().top);
});
$("#strip").addEventListener("mouseleave", hideTip);
$("#strip").addEventListener("click", (e) => { const id = e.target.dataset?.id; if (id) { setTab("mapa"); select(id); } });

/* ───────── Mapa ───────── */
const map = $("#map");
const edges = $("#edges");

function buildMap() {
  let html = "";
  for (let lvl = 1; lvl <= 10; lvl++) {
    const list = COURSES.filter((c) => c.level === lvl);
    html += `<div class="col"><div class="col-head"><span class="roman">${ROMAN[lvl]}</span><span class="cnt" data-cnt="${lvl}"></span></div>`;
    list.forEach((c, r) => {
      html += `<button class="course" data-id="${c.id}" style="--c:${lvl - 1};--r:${r}">
        <span class="code">${c.id}</span><span class="name">${esc(c.name)}</span><span class="ico"></span></button>`;
    });
    html += `</div>`;
  }
  map.insertAdjacentHTML("beforeend", html);
  map.classList.add("intro");
  setTimeout(() => map.classList.remove("intro"), 1600);
}

function renderMap(P) {
  const counts = { A: 0, C: 0, T: 0, D: 0, P: 0 };
  $$(".course", map).forEach((el) => {
    const id = el.dataset.id;
    const st = statusOf(id, P.now, P.uvNow);
    if (counts[st] != null) counts[st]++;
    const crit = P.crit.has(id) && (st === "D" || st === "P");
    const prev = el.dataset.st;
    el.className = `course ${st}${crit ? " crit" : ""}`;
    el.dataset.st = st;
    if (prev && prev !== st) replay(el, "pop");
    const g = st === "C" ? gradeOf(id) : null;
    el.querySelector(".ico").textContent = st === "T" && P.now.has(id) ? "✓" : g?.nf != null ? g.nf.toFixed(1) : ICON[st] || "";
    el.classList.toggle("graded", !!g);
    el.classList.toggle("fail", st === "C" && !passes(id));
    el.title = BY_ID[id].name + (g ? ` · nota ${g.nf ?? "—"}` : "");
  });
  for (let lvl = 1; lvl <= 10; lvl++) {
    const list = COURSES.filter((c) => c.level === lvl && P.req.includes(c.id));
    const a = list.filter((c) => P.now.has(c.id)).length;
    const el = $(`[data-cnt="${lvl}"]`, map);
    el.textContent = `${a}/${list.length}`;
    el.classList.toggle("full", a === list.length);
  }
  $("#legend").innerHTML = ["A", "C", "T", "D", "P"].map((s) =>
    `<button data-filter="${s}" aria-pressed="${ui.filter === s}"><span class="sw ${s}"></span><span class="lbl">${s === "P" ? "Bloqueada" : NAME[s]}</span><span class="n">${counts[s]}</span></button>`
  ).join("");
  highlight();
}

function drawEdges() {
  const base = map.getBoundingClientRect();
  if (!base.width) return;
  const pos = {};
  $$(".course", map).forEach((el) => {
    const r = el.getBoundingClientRect();
    pos[el.dataset.id] = { l: r.left - base.left, r: r.right - base.left, y: r.top - base.top + r.height / 2 };
  });
  let html = "";
  for (const c of COURSES) for (const from of c.req) {
    const a = pos[from], b = pos[c.id];
    const g = Math.min(60, (b.l - a.r) / 2);
    html += `<path data-from="${from}" data-to="${c.id}" d="M${a.r},${a.y} C${a.r + g},${a.y} ${b.l - g},${b.y} ${b.l},${b.y}"/>`;
  }
  edges.innerHTML = html;
  $$("path", edges).forEach((p) => p.style.setProperty("--len", Math.ceil(p.getTotalLength())));
  highlight();
}

function highlight() {
  const focus = ui.hover || ui.selected;
  map.classList.toggle("focus", !!focus);
  const anc = focus ? ancestors(focus) : new Set();
  const desc = focus ? descendants(focus) : new Set();
  const q = norm(ui.query.trim());
  const searching = !!(q || ui.filter);
  map.classList.toggle("searching", searching && !focus);
  $$(".course", map).forEach((el) => {
    const id = el.dataset.id;
    el.classList.toggle("is-self", id === focus);
    el.classList.toggle("is-anc", anc.has(id));
    el.classList.toggle("is-desc", desc.has(id));
    el.classList.toggle("is-selected", id === ui.selected);
    const match = q ? norm(id + " " + BY_ID[id].name).includes(q) : ui.filter ? el.dataset.st === ui.filter : false;
    el.classList.toggle("is-match", searching && match);
  });
  $$("path", edges).forEach((p) => {
    const f = p.dataset.from, t = p.dataset.to;
    const r = !!focus && anc.has(f) && (t === focus || anc.has(t));
    const o = !!focus && (f === focus || desc.has(f)) && desc.has(t);
    if (r !== p.classList.contains("e-req")) p.classList.toggle("e-req", r);
    if (o !== p.classList.contains("e-open")) p.classList.toggle("e-open", o);
  });
}

/* ───────── Panel lateral ───────── */
function renderDrawer(P, animate = false) {
  const d = $("#drawer");
  const id = ui.selected;
  d.classList.toggle("open", !!id);
  $("#scrim").classList.toggle("on", !!id);
  if (!id) return;
  const c = BY_ID[id];
  const st = statusOf(id, P.now, P.uvNow);
  const raw = store.status[id] || "P";
  const pending = new Set();
  const walk = (x) => BY_ID[x].req.forEach((r) => { if (!P.now.has(r) && !pending.has(r)) { pending.add(r); walk(r); } });
  walk(id);
  const reqSet = new Set(P.req);
  const opens = [...descendants(id)].filter((x) => reqSet.has(x) && !P.now.has(x)).length;
  const t = P.termOf[id];
  const segIdx = ["P", "A", "C", "T"].indexOf(raw);
  const chip = (x) => { const s = statusOf(x, P.now, P.uvNow); return `<button class="chip ${s}" data-go="${x}" title="${esc(BY_ID[x].name)}">${ICON[s] || ""} ${x}</button>`; };
  const isCrit = P.crit.has(id) && st !== "A" && st !== "T";
  const isEq = st === "T";
  const eqOn = isEq && P.now.has(id);
  const at = isEq ? (P.done.has(id) && !eqOn ? 0 : P.activeAt[id]) : null;
  const planTile = st === "A" || eqOn ? `<span class="v">✓</span>` : st === "C" ? `<span class="v sm">${passes(id) ? "pasa" : "repite"}</span>`
    : isEq ? (at != null ? `<span class="v sm">${cycleLabel(store.start, at)}</span>` : `<span class="v">—</span>`)
    : t != null ? `<span class="v sm">${cycleLabel(store.start, t)}</span>` : `<span class="v">—</span>`;
  const blocked = pending.size || (c.uvReq && P.uvEff < c.uvReq);
  const g = gradeOf(id);
  const gradeSec = st === "C" ? `<div class="d-sec grade ${passes(id) ? "pass" : "fail"}"><h4>Nota</h4><div class="g-row"><span class="g-nf">${g?.nf != null ? g.nf.toFixed(1) : "—"}</span><span class="g-res">${g ? (g.pass ? "Pasa ✓" : "No pasa ✗") : passes(id) ? "Sin nota · se asume que pasa" : "Sin nota · se asume que no"}</span></div></div>` : "";

  d.innerHTML = `
    <div class="d-top"><span>${id} · CICLO ${ROMAN[c.level]}</span><button class="d-close" data-close aria-label="Cerrar">✕</button></div>
    <h3 class="d-title">${esc(c.name)}</h3>
    <div class="seg"><span class="seg-ink" style="transform:translateX(${segIdx * 100}%);background:${COLOR[raw]}"></span>
      ${["P", "A", "C", "T"].map((s) => `<button data-s="${s}" aria-pressed="${raw === s}">${NAME[s]}</button>`).join("")}</div>
    <div class="tiles">
      <div class="tile ${blocked ? "alert" : "good"}"><span class="v">${pending.size}</span><span class="k">faltan</span></div>
      <div class="tile"><span class="v">${opens}</span><span class="k">abre</span></div>
      <div class="tile ${isCrit ? "alert" : ""}">${planTile}<span class="k">${isEq ? (eqOn ? "válida" : "se activa") : isCrit ? "crítica" : "plan"}</span></div>
    </div>
    <div class="d-sec req"><h4>Pide</h4><div class="chips">${c.req.length ? c.req.map(chip).join("") : `<span class="none">${c.uvReq ? `${c.uvReq} UV` : "Nada"}</span>`}</div></div>
    <div class="d-sec open"><h4>Abre</h4><div class="chips">${UNLOCKS[id].length ? UNLOCKS[id].map(chip).join("") : `<span class="none">Nada</span>`}</div></div>
    ${gradeSec}
    ${c.uvReq ? `<div class="d-sec uv"><h4>UV ${P.f > 1 ? "· portal" : ""}</h4><div class="meter"><i style="width:${Math.min(100, (P.uvEff / c.uvReq) * 100)}%"></i></div><div class="meter-k">${P.uvEff} / ${c.uvReq}</div></div>` : ""}
    ${c.group ? `<div class="d-sec uv"><h4>Ruta</h4><div class="chips">${TRACKS.map((tr) => `<button class="chip ${store.track === tr.id ? "on" : ""}" data-track="${tr.id}">${SHORT[tr.id]}</button>`).join("")}</div></div>` : ""}`;
  if (animate) replay(d, "anim");
}

/* ───────── Plan ───────── */
function buildBars() {
  $("#bars").innerHTML = Array.from({ length: 8 }, (_, i) =>
    `<button class="bar" data-k="${i + 1}"><span class="val"></span><span class="fill"></span><span class="k">${i + 1}</span></button>`
  ).join("");
}

function renderPlan(P) {
  const n = P.remaining.length ? P.result.terms.length : 0;
  countTo($("#v-cycles"), n);
  swapText($("#v-grad"), n ? cycleLabel(store.start, n - 1) : "¡Listo!");

  const data = Array.from({ length: 8 }, (_, i) => plan({ done: P.done, required: P.req, perCycle: i + 1, equiv: P.equiv, fixed: P.fixed, uvFactor: P.f }).terms.length);
  const max = Math.max(1, ...data);
  $$("#bars .bar").forEach((b, i) => {
    b.classList.toggle("sel", i + 1 === store.perCycle);
    b.querySelector(".val").textContent = data[i];
    const h = Math.max(4, Math.round((data[i] / max) * 104)) + "px";
    requestAnimationFrame(() => requestAnimationFrame(() => (b.querySelector(".fill").style.height = h)));
    b.title = `${i + 1} por ciclo → ${data[i]} ciclos`;
  });

  $$("#start-term button").forEach((b) => b.setAttribute("aria-pressed", +b.dataset.term === store.start.term));
  $("#start-year").textContent = store.start.year;
  $("#track").innerHTML = TRACKS.map((t) => `<button data-track="${t.id}" aria-pressed="${store.track === t.id}" title="${t.pair.join(" → ")}">${SHORT[t.id]}</button>`).join("");
  $("#opt-cursando").checked = store.assumeCursando;
  $("#opt-uvportal").checked = store.uvRule !== "strict";

  const sug = new Set(P.auto.terms[0] || []);
  const impact = delayImpact({ done: P.done, required: P.req, perCycle: store.perCycle, candidates: P.candidates.filter((id) => !P.fixed.includes(id)), equiv: P.equiv, fixed: P.fixed, uvFactor: P.f });
  const reqSet = new Set(P.req);
  const fx = new Set(P.fixed);
  const list = [...P.candidates].sort((a, b) => fx.has(b) - fx.has(a) || (impact[b] || 0) - (impact[a] || 0) || sug.has(b) - sug.has(a) || P.H[b] - P.H[a] || a.localeCompare(b));
  const picker = $("#picker");
  picker.innerHTML = list.length ? list.map((id, i) => {
    const opens = [...descendants(id)].filter((x) => reqSet.has(x) && !P.done.has(x)).length;
    const on = P.pick.includes(id) || fx.has(id);
    return `<button class="pick ${on ? "on" : ""} ${fx.has(id) ? "fixed" : ""} ${!P.pick.length && sug.has(id) && !fx.has(id) ? "sug" : ""}" data-pick="${id}" style="--i:${i}">
      <span class="code">${id}</span><span class="name">${esc(BY_ID[id].name)}</span>
      <span class="badges">${fx.has(id) ? `<span class="badge ins" title="Ya inscrita en el portal">inscrita</span>` : ""}${impact[id] > 0 ? `<span class="badge crit" title="Si la pospones te atrasas">+${impact[id]}</span>` : ""}${opens ? `<span class="badge open" title="Materias que abre">↗${opens}</span>` : ""}</span></button>`;
  }).join("") : `<span class="empty">Nada disponible</span>`;
  const sigP = list.join();
  if (ui.sig.picker !== sigP) { ui.sig.picker = sigP; replay(picker, "anim"); }

  const pill = $("#pick-count");
  const delay = P.pick.length ? P.result.terms.length - P.auto.terms.length : 0;
  const mine = P.pick.length + P.fixed.length;
  pill.textContent = P.pick.length ? `${mine} · ${mine * 4} UV${delay > 0 ? ` · +${delay} ciclo${delay > 1 ? "s" : ""}` : ""}` : `sugerencia · ${sug.size}`;
  pill.classList.toggle("delay", delay > 0);

  const tl = $("#timeline");
  const cur = ids((s) => s === "C");
  const nowCard = cur.length ? `
    <div class="term now" style="--i:0">
      <div class="term-head"><span class="lbl">Ahora</span><span class="n">${cur.filter(passes).length}/${cur.length} ✓</span></div>
      ${cur.map((id) => { const g = gradeOf(id), ok = passes(id); return `<button class="tchip ${ok ? "pass" : "fail"}" data-go="${id}" title="${g ? `Nota final ${g.nf ?? "—"} · ${esc(g.res || "")}` : "Sin nota todavía"}"><span class="code">${id}<b class="nf">${g?.nf != null ? g.nf.toFixed(1) : "—"} ${ok ? "✓" : "✗"}</b></span><span class="name">${esc(BY_ID[id].name)}</span></button>`; }).join("")}
    </div>` : "";
  tl.innerHTML = nowCard + P.result.terms.map((t, i) => `
    <div class="term ${i === 0 && (P.pick.length || P.fixed.length) ? "mine" : ""} ${i === P.result.terms.length - 1 ? "last" : ""}" style="--i:${i + (cur.length ? 1 : 0)}">
      <div class="term-head"><span class="lbl">${cycleLabel(store.start, i)}</span><span class="n">${t.length}</span></div>
      ${t.map((id) => `<button class="tchip ${P.crit.has(id) ? "crit" : ""} ${i === 0 && fx.has(id) ? "fix" : ""}" data-go="${id}"><span class="code">${id}</span><span class="name">${esc(BY_ID[id].name)}</span></button>`).join("")}
      ${(P.result.activations[i] || []).map((id) => `<button class="tchip eq" data-go="${id}" title="Equivalencia que se activa al terminar este ciclo"><span class="code">⧗ ${id} · equiv.</span><span class="name">${esc(BY_ID[id].name)}</span></button>`).join("")}
    </div>`).join("") || `<span class="empty">Pénsum completo ✦</span>`;
  const sigT = JSON.stringify([P.result.terms, cur]);
  if (ui.sig.tl !== sigT) { ui.sig.tl = sigT; replay(tl, "anim"); }
}

/* ───────── Avance ───────── */
function renderAvance(P) {
  const a = P.now.size, c = ids((s) => s === "C").length, t = equivIds().filter((id) => !P.now.has(id)).length;
  const R = 52, L = 2 * Math.PI * R, total = 44;
  const donut = $("#donut");
  if (!donut.children.length) {
    donut.innerHTML = `<circle cx="60" cy="60" r="${R}" stroke="var(--rule-soft)"/>` +
      ["var(--ok)", "var(--tra)", "var(--cur)"].map((col) => `<circle cx="60" cy="60" r="${R}" stroke="${col}" stroke-dasharray="0 ${L}"/>`).join("");
  }
  const arcs = [...donut.children].slice(1);
  let off = 0;
  const vals = [a, t, c].map((n) => { const len = (n / total) * L; const r = { len, off }; off += len; return r; });
  requestAnimationFrame(() => requestAnimationFrame(() => arcs.forEach((el, i) => {
    el.setAttribute("stroke-dasharray", `${Math.max(0, vals[i].len - (vals[i].len ? 1.5 : 0))} ${L}`);
    el.setAttribute("stroke-dashoffset", -vals[i].off);
  })));
  countTo($("#donut-pct"), Math.round((a / total) * 100));
  $("#donut-legend").innerHTML = [["A", a], ["C", c], ["T", t]].map(([s, n]) => `<div><span class="sw ${s}"></span>${NAME[s]} <b>${n}</b></div>`).join("");
}

/* ───────── Pestañas ───────── */
function moveInk() {
  const b = $(`.tabs [data-tab="${ui.tab}"]`), ink = $("#tab-ink");
  ink.style.left = b.offsetLeft + 14 + "px";
  ink.style.width = b.offsetWidth - 28 + "px";
}
function setTab(tab) {
  if (ui.tab === tab) return;
  if (tab !== "mapa") ui.selected = null;
  ui.tab = tab;
  $$(".tabs [data-tab]").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === tab));
  $$(".panel").forEach((p) => (p.hidden = p.id !== "tab-" + tab));
  moveInk();
  if (tab === "plan") { ui.sig = {}; $$("#bars .fill").forEach((f) => (f.style.height = "0")); $("#v-cycles").dataset.v = 0; }
  if (tab === "avance") { $("#donut").innerHTML = ""; $("#donut-pct").dataset.v = 0; }
  render();
  if (tab === "mapa") requestAnimationFrame(drawEdges);
}

/* ───────── Render ───────── */
function render(opts = {}) {
  const P = compute();
  renderHead(P);
  renderMap(P);
  renderDrawer(P, opts.animateDrawer);
  if (ui.tab === "plan") renderPlan(P);
  if (ui.tab === "avance") renderAvance(P);
}

function setStatus(id, s) {
  if (!s || s === "P") delete store.status[id]; else store.status[id] = s;
  const t = trackOf(id);
  if (t && s && s !== "P") store.track = t.id;
  save(); render();
}
function select(id) {
  const changed = ui.selected !== id;
  ui.selected = id;
  render({ animateDrawer: changed && !!id });
  if (id) $(`.course[data-id="${id}"]`, map)?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
}

/* ───────── Eventos ───────── */
map.addEventListener("click", (e) => {
  const card = e.target.closest(".course");
  if (!card) return;
  const id = card.dataset.id;
  if (store.markMode) {
    const next = CYCLE[(CYCLE.indexOf(store.status[id]) + 1) % CYCLE.length];
    setStatus(id, next);
    toast(`${id} · ${NAME[next || "P"]}`);
  } else select(ui.selected === id ? null : id);
});
map.addEventListener("mouseover", (e) => {
  const id = e.target.closest(".course")?.dataset.id || null;
  if (id !== ui.hover) { ui.hover = id; highlight(); }
});
map.addEventListener("mouseleave", () => { ui.hover = null; highlight(); });

$("#legend").addEventListener("click", (e) => {
  const b = e.target.closest("[data-filter]");
  if (!b) return;
  ui.filter = ui.filter === b.dataset.filter ? null : b.dataset.filter;
  ui.query = ""; $("#search").value = "";
  $$("#legend button").forEach((x) => x.setAttribute("aria-pressed", x.dataset.filter === ui.filter));
  highlight();
});
$("#search").addEventListener("input", (e) => { ui.query = e.target.value; ui.filter = null; highlight(); });
$("#search").addEventListener("keydown", (e) => {
  if (e.key === "Enter") { const f = $(".course.is-match", map); if (f) select(f.dataset.id); }
});
$("#mark-mode").checked = store.markMode;
$("#mark-mode").addEventListener("change", (e) => { store.markMode = e.target.checked; save(); });

$("#drawer").addEventListener("click", (e) => {
  const s = e.target.closest("[data-s]");
  if (s) return setStatus(ui.selected, s.dataset.s);
  const go = e.target.closest("[data-go]");
  if (go) return select(go.dataset.go);
  const tr = e.target.closest("[data-track]");
  if (tr) { store.track = tr.dataset.track; store.nextPick = []; save(); return render(); }
  if (e.target.closest("[data-close]")) select(null);
});
document.addEventListener("click", (e) => {
  if (!ui.selected) return;
  if (e.target.closest("#drawer, .course, #strip, .tchip, .legend, .search, .tabs")) return;
  select(null);
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && ui.selected) select(null); });

$(".tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) setTab(b.dataset.tab); });

$("#bars").addEventListener("click", (e) => {
  const b = e.target.closest("[data-k]");
  if (b) { store.perCycle = +b.dataset.k; store.nextPick = []; save(); render(); }
});
$("#start-term").addEventListener("click", (e) => {
  const b = e.target.closest("[data-term]");
  if (b) { store.start.term = +b.dataset.term; store.startManual = true; save(); render(); }
});
$(".stepper").addEventListener("click", (e) => {
  const b = e.target.closest("[data-year]");
  if (b) { store.start.year = Math.min(2040, Math.max(2020, store.start.year + +b.dataset.year)); store.startManual = true; save(); render(); }
});
$("#track").addEventListener("click", (e) => {
  const b = e.target.closest("[data-track]");
  if (b) { store.track = b.dataset.track; store.nextPick = []; save(); render(); }
});
$("#opt-cursando").addEventListener("change", (e) => { store.assumeCursando = e.target.checked; store.nextPick = []; save(); render(); });
$("#opt-uvportal").addEventListener("change", (e) => { store.uvRule = e.target.checked ? "portal" : "strict"; store.nextPick = []; save(); render(); });
$("#picker").addEventListener("click", (e) => {
  const b = e.target.closest("[data-pick]");
  if (!b) return;
  const cands = compute().candidates;
  const set = new Set(store.nextPick.filter((x) => cands.includes(x)));
  const id = b.dataset.pick;
  if (b.classList.contains("fixed")) return toast("Ya está inscrita en el portal");
  if (set.has(id)) set.delete(id);
  else if (set.size >= 8) return toast("Máximo 8 materias (32 UV)");
  else set.add(id);
  store.nextPick = [...set]; save(); render();
});
$("#pick-suggest").addEventListener("click", () => { store.nextPick = [...(compute().auto.terms[0] || [])]; save(); render(); });
$("#pick-clear").addEventListener("click", () => { store.nextPick = []; save(); render(); });
$("#timeline").addEventListener("click", (e) => {
  const go = e.target.closest("[data-go]");
  if (go) { setTab("mapa"); select(go.dataset.go); }
});

/* ───────── Importar / compartir ───────── */
const SITE = location.origin + location.pathname;
// Se ejecuta en la consola de portal.udb.edu.sv: lee Pénsum + Expediente y abre Ruta de grado.
async function portalScript(SITE) {
  const B = "https://portal.udb.edu.sv/EstudiantesPlus/";
  const R = /^[A-Z]{3}\d{3}$/, o = {}, W = { A: 3, T: 2, C: 1 };
  const put = (c, s) => { if (!o[c] || W[s] > W[o[c]]) o[c] = s; };
  const log = (m, c = "#8a8173") => console.log("%c" + m, `color:${c};font-size:13px;font-weight:600`);
  if (!location.hostname.endsWith("portal.udb.edu.sv")) return log("✕ Corre esto en portal.udb.edu.sv con tu sesión iniciada", "#b5402a");
  const fromPensum = (d) => {
    const m = d.getElementById("materia"), e = d.getElementById("estado");
    if (!m || !e) return 0;
    const s = e.value.split(",");
    m.value.split(",").forEach((c, i) => { c = c.trim(); const t = (s[i] || "").trim(); if (t === "A") put(c, "A"); else if (t === "I") put(c, "C"); });
    return 1;
  };
  const fromExp = (d) => {
    let n = 0;
    d.querySelectorAll("tr").forEach((tr) => {
      const td = [...tr.cells].map((x) => x.textContent.trim());
      const c = td.find((x) => R.test(x));
      if (!c) return;
      const r = td.map((x) => x.toLowerCase());
      if (r.some((x) => /^equiv\.?\s*\(p\)/.test(x))) { put(c, "T"); n++; }
      else if (r.some((x) => /^(aprobad|equivalencia|convalidaci)/.test(x))) { put(c, "A"); n++; }
    });
    return n;
  };
  const viaFetch = async (p) => new DOMParser().parseFromString(await (await fetch(B + p, { credentials: "include" })).text(), "text/html");
  const viaFrame = (p) => new Promise((res) => {
    const f = document.createElement("iframe");
    f.style.cssText = "position:fixed;left:-9999px;width:800px;height:600px";
    f.src = B + p;
    f.onload = () => setTimeout(() => { try { res(f.contentDocument); } catch { res(null); } }, 2500);
    document.body.appendChild(f);
    setTimeout(() => res(null), 20000);
  });
  const read = async (p, fn) => {
    if (location.pathname.includes(p) && fn(document)) return 1;
    try { if (fn(await viaFetch(p))) return 1; } catch {}
    const d = await viaFrame(p);
    return d ? fn(d) : 0;
  };
  log("Leyendo Pénsum y Expediente…");
  const okP = await read("ESTPensum", fromPensum);
  const okE = await read("Expediente", fromExp);
  if (!okP) log("⚠ No pude leer el Pénsum (sin materias cursando)", "#b9821a");
  if (!okE) log("⚠ No pude leer el Expediente (sin equivalencias pendientes)", "#b9821a");
  const k = Object.keys(o);
  if (!k.length) return log("✕ No encontré materias. ¿Iniciaste sesión?", "#b5402a");
  const n = (s) => k.filter((c) => o[c] === s).length;
  log(`✓ ${n("A")} aprobadas · ${n("C")} cursando · ${n("T")} equiv. (P). Abriendo Ruta de grado…`, "#4b6a33");
  const url = SITE + "#import=" + k.map((c) => c + "." + o[c]).join(",") + "&auto=1";
  if (!window.open(url, "_blank")) location.href = url;
}
const SCRIPT = `(${portalScript})(${JSON.stringify(SITE)})`;
const RANK = { A: 3, T: 2, C: 1 };

$("#copy-script").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(SCRIPT); toast("Script copiado ✓"); replay($("#copy-script"), "done"); }
  catch { prompt("Copia el script:", SCRIPT); }
});
$("#copy-link").addEventListener("click", async () => {
  const url = SITE + "#import=" + Object.entries(store.status).map(([id, s]) => `${id}.${s}`).join(",") + (store.track ? `&ruta=${store.track}` : "");
  try { await navigator.clipboard.writeText(url); toast("Enlace copiado"); } catch { prompt("Copia este enlace:", url); }
});
$("#reset").addEventListener("click", () => {
  if (!confirm("¿Borrar tu avance?")) return;
  store.status = {}; store.track = null; store.nextPick = []; save(); ui.selected = null; render(); toast("Avance borrado");
});

function parseCode(text) {
  text = (text || "").trim();
  let raw = null, ruta = null, auto = false;
  if (text.startsWith("RUTA:")) raw = text.slice(5);
  else {
    const i = text.indexOf("#");
    const h = new URLSearchParams(i >= 0 ? text.slice(i + 1) : "");
    raw = h.get("import"); ruta = h.get("ruta"); auto = h.get("auto") === "1";
  }
  if (raw == null) return null;
  const status = {};
  for (const part of raw.split(",")) {
    const [id, s] = part.trim().split(".");
    if (BY_ID[id] && RANK[s]) status[id] = s;
  }
  return Object.keys(status).length ? { status, auto, ruta: TRACKS.find((t) => t.id === ruta)?.id || null } : null;
}

function offerImport(data) {
  const cnt = (x) => Object.values(data.status).filter((s) => s === x).length;
  const parts = [["A", "aprobadas"], ["C", "cursando"], ["T", "equiv. (P)"]].filter(([s]) => cnt(s)).map(([s, l]) => `<b>${cnt(s)}</b> ${l}`);
  const banner = $("#import-banner");
  banner.innerHTML = `<span>Importar ${parts.join(" · ")}</span><span class="sp"></span>
    <button class="btn" data-apply>Aplicar</button><button class="btn ghost" data-dismiss>✕</button>`;
  banner.hidden = false;
  replay(banner, "flash");
  banner.onclick = (e) => {
    if (e.target.closest("[data-apply]")) {
      for (const [id, s] of Object.entries(data.status)) {
        const cur = store.status[id];
        if (!cur || RANK[s] >= RANK[cur]) store.status[id] = s;
      }
      store.track = data.ruta || store.track || Object.keys(store.status).map(trackOf).find(Boolean)?.id || null;
      store.nextPick = [];
      save(); render(); toast("Avance importado ✓");
      banner.hidden = true;
    } else if (e.target.closest("[data-dismiss]")) banner.hidden = true;
  };
}

function readImport() {
  if (!location.hash.includes("import=")) return;
  const data = parseCode(location.href);
  history.replaceState(null, "", location.pathname + location.search);
  if (!data) return toast("El enlace no trae materias");
  if (data.auto) applySnapshot(data); else offerImport(data);
}

// Importación completa desde el script: reemplaza el avance con lo que dice el portal.
function applySnapshot(data) {
  store.status = { ...data.status };
  store.track = Object.keys(store.status).map(trackOf).find(Boolean)?.id || store.track;
  store.nextPick = [];
  save();
  const n = (s) => Object.values(data.status).filter((x) => x === s).length;
  setTimeout(() => toast(`Importado ✓ ${n("A")} aprobadas · ${n("C")} cursando · ${n("T")} equiv. (P)`), 600);
}

document.addEventListener("paste", (e) => {
  if (e.target.closest?.("input, textarea")) return;
  const data = parseCode(e.clipboardData?.getData("text"));
  if (data) { e.preventDefault(); offerImport(data); }
  else if (ui.tab === "avance") toast("Eso no es un código del script");
});


/* ───────── Sincronización con el portal ───────── */
const SYNC_URL = "https://ruta-grado-sync.franc1sc0-sv-xd.workers.dev/sync";
const CRED_KEY = "ruta-grado-cuenta";
const cred = {
  get() { try { return JSON.parse(decodeURIComponent(escape(atob(localStorage.getItem(CRED_KEY) || "")))); } catch { return null; } },
  set(u, p) { localStorage.setItem(CRED_KEY, btoa(unescape(encodeURIComponent(JSON.stringify({ u, p }))))); },
  clear() { localStorage.removeItem(CRED_KEY); },
};
let syncing = false;

// Primer módulo a planificar: el de las inscritas futuras, o el siguiente al actual del portal.
function nextStart(current, inscritas) {
  const [t, y] = current.split(" ").map(Number);
  const cur = y * 100 + t;
  const future = inscritas.map((x) => x.mod).filter((m) => m > cur).sort((a, b) => a - b)[0];
  const norm = (yy, tt) => (tt > 2 ? { year: yy + 1, term: 1 } : { year: yy, term: tt });
  if (future) return norm(Math.floor(future / 100), future % 100);
  return t >= 2 ? { year: y + 1, term: 1 } : { year: y, term: 2 };
}

function ago(t) {
  if (!t) return "";
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return "ahora";
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  return h < 24 ? `hace ${h} h` : `hace ${Math.round(h / 24)} d`;
}

function renderAccount(err) {
  const c = cred.get();
  $("#login-form").hidden = !!c;
  $("#linked").hidden = !c;
  $("#sync-btn").hidden = !c;
  $("#sync-when").textContent = syncing ? "sincronizando" : ago(store.lastSync);
  if (c) {
    $("#lk-user").textContent = c.u;
    $("#lk-when").textContent = syncing ? "sincronizando…" : store.lastSync ? `sincronizado ${ago(store.lastSync)}` : "";
  }
  const errEl = c ? $("#lk-err") : $("#lg-err");
  errEl.hidden = !err; errEl.textContent = err || "";
  $("#sync-btn").classList.toggle("err", !!err && !!c);
  [$("#lg-go"), $("#lk-sync")].forEach((b) => (b.disabled = syncing));
}

async function syncNow({ fromForm = false } = {}) {
  const c = cred.get();
  if (!c || syncing) return;
  syncing = true; document.body.classList.add("syncing"); renderAccount();
  let error = null;
  try {
    const res = await fetch(SYNC_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ usuario: c.u, password: c.p }) });
    const r = await res.json().catch(() => ({ ok: false, error: "El servidor no respondió" }));
    if (!r.ok) throw Object.assign(new Error(r.error || "No se pudo sincronizar"), { auth: res.ok });
    const status = Object.fromEntries(Object.entries(r.status || {}).filter(([id, s]) => BY_ID[id] && ["A", "C", "T"].includes(s)));
    const before = JSON.stringify(store.status);
    store.status = status;
    store.track = Object.keys(status).map(trackOf).find(Boolean)?.id || store.track;
    if (before !== JSON.stringify(status)) store.nextPick = [];
    store.grades = Object.fromEntries(Object.entries(r.grades || {}).filter(([id]) => BY_ID[id]));
    store.inscritas = (r.inscritas || []).filter((x) => BY_ID[x.code]);
    store.uvPortal = r.uvPortal ?? null;
    if (r.current && !store.startManual) store.start = nextStart(r.current, store.inscritas);
    store.lastSync = Date.now();
    save();
    const n = (s) => Object.values(status).filter((x) => x === s).length;
    const ins = store.inscritas.length;
    toast(`Sincronizado ✓ ${n("A")} aprobadas · ${n("C")} cursando${ins ? ` · ${ins} inscritas` : ""} · ${n("T")} equiv. (P)`);
    if (!r.read?.expediente) setTimeout(() => toast("⚠ No se pudo leer el Expediente"), 2200);
  } catch (e) {
    error = e.message === "Failed to fetch" ? "Sin conexión con el servidor" : e.message;
    if (fromForm && e.auth) cred.clear();
    toast(error);
  } finally {
    syncing = false; document.body.classList.remove("syncing");
    render(); renderAccount(error);
  }
}

$("#login-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const u = $("#lg-user").value.trim(), p = $("#lg-pass").value;
  if (!u || !p) return;
  cred.set(u, p);
  $("#lg-pass").value = "";
  syncNow({ fromForm: true });
});
$("#lk-sync").addEventListener("click", () => syncNow());
$("#sync-btn").addEventListener("click", () => syncNow());
$("#lk-out").addEventListener("click", () => { cred.clear(); store.lastSync = null; save(); renderAccount(); toast("Cuenta desconectada"); });
setInterval(() => renderAccount(), 60000);

/* ───────── Inicio ───────── */
buildMap();
buildBars();
readImport();
render();
moveInk();
renderAccount();
if (cred.get()) setTimeout(() => syncNow(), 700);
addEventListener("resize", () => { clearTimeout(drawEdges.t); drawEdges.t = setTimeout(() => { drawEdges(); moveInk(); }, 120); });
addEventListener("hashchange", () => { readImport(); render(); });
addEventListener("storage", (e) => {
  if (e.key !== KEY) return;
  try { Object.assign(store, JSON.parse(e.newValue) || {}); render(); toast("Avance actualizado ✓"); } catch {}
});
document.fonts?.ready.then(() => { drawEdges(); moveInk(); });
setTimeout(drawEdges, 1700);
window.__ruta = { setTab, select };
