import { COURSES, TRACKS } from "./data.js";
import {
  BY_ID, UNLOCKS, ancestors, descendants, trackOf, requiredIds, sumUV, canTake,
  heights, plan, delayImpact, cycleLabel, ROMAN,
} from "./engine.js";

/* ───────── Estado ───────── */
const KEY = "ruta-grado-icc-904-v1";
const NAME = { P: "Pendiente", A: "Aprobada", C: "Cursando", T: "Trámite", D: "Disponible", X: "Otra ruta" };
const ICON = { A: "✓", C: "◐", T: "⧗", D: "●" };
const COLOR = { P: "var(--ink)", A: "var(--ok)", C: "var(--cur)", T: "var(--tra)" };
const CYCLE = [undefined, "A", "C", "T"];
const SHORT = { SGC: "Conocimiento", SSI: "Seguridad", STI: "Gobierno TI" };

const defaultStart = () => {
  const d = new Date();
  return d.getMonth() >= 6 ? { year: d.getFullYear() + 1, term: 1 } : { year: d.getFullYear(), term: 2 };
};
const store = Object.assign(
  { status: {}, track: null, perCycle: 5, start: defaultStart(), assumeCursando: true, countTramite: true, nextPick: [], markMode: false },
  (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })()
);
const save = () => localStorage.setItem(KEY, JSON.stringify(store));
const ui = { tab: "mapa", selected: null, hover: null, filter: null, query: "", sig: {} };

/* ───────── Derivados ───────── */
const ids = (pred) => Object.keys(store.status).filter((id) => BY_ID[id] && pred(store.status[id]));
const required = () => requiredIds(store.track || TRACKS[0].id);
const doneNow = () => new Set(ids((s) => s === "A" || (s === "T" && store.countTramite)));
function doneForPlan() {
  const d = doneNow();
  if (store.assumeCursando) ids((s) => s === "C").forEach((id) => d.add(id));
  return d;
}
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
  const candidates = req.filter((id) => canTake(id, done, uv));
  const pick = store.nextPick.filter((id) => candidates.includes(id));
  const auto = plan({ done, required: req, perCycle: store.perCycle });
  const result = pick.length ? plan({ done, required: req, perCycle: store.perCycle, forced: pick }) : auto;
  const H = heights(req, done);
  const termOf = {};
  result.terms.forEach((t, i) => t.forEach((id) => (termOf[id] = i)));
  const crit = new Set(Object.keys(termOf).filter((id) => termOf[id] + H[id] === result.terms.length));
  const now = doneNow();
  return { done, req, uv, candidates, pick, auto, result, H, termOf, crit, now, uvNow: sumUV(now) };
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
  countTo($("#st-done"), ids((s) => s === "A").length);
  const remaining = P.req.some((id) => !P.done.has(id));
  const n = remaining ? P.result.terms.length : 0;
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
    el.querySelector(".ico").textContent = ICON[st] || "";
    el.title = BY_ID[id].name;
  });
  for (let lvl = 1; lvl <= 10; lvl++) {
    const list = COURSES.filter((c) => c.level === lvl && P.req.includes(c.id));
    const a = list.filter((c) => store.status[c.id] === "A").length;
    const el = $(`[data-cnt="${lvl}"]`, map);
    el.textContent = `${a}/${list.length}`;
    el.classList.toggle("full", a === list.length);
  }
  $("#legend").innerHTML = ["A", "C", "T", "D", "P"].map((s) =>
    `<button data-filter="${s}" aria-pressed="${ui.filter === s}"><span class="sw ${s}"></span>${s === "P" ? "Bloqueada" : NAME[s]}<span class="n">${counts[s]}</span></button>`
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
  const planTile = st === "A" || st === "T" ? `<span class="v">✓</span>` : st === "C" ? `<span class="v sm">ahora</span>` : t != null ? `<span class="v sm">${cycleLabel(store.start, t)}</span>` : `<span class="v">—</span>`;
  const blocked = pending.size || (c.uvReq && P.uvNow < c.uvReq);

  d.innerHTML = `
    <div class="d-top"><span>${id} · CICLO ${ROMAN[c.level]}</span><button class="d-close" data-close aria-label="Cerrar">✕</button></div>
    <h3 class="d-title">${esc(c.name)}</h3>
    <div class="seg"><span class="seg-ink" style="transform:translateX(${segIdx * 100}%);background:${COLOR[raw]}"></span>
      ${["P", "A", "C", "T"].map((s) => `<button data-s="${s}" aria-pressed="${raw === s}">${NAME[s]}</button>`).join("")}</div>
    <div class="tiles">
      <div class="tile ${blocked ? "alert" : "good"}"><span class="v">${pending.size}</span><span class="k">faltan</span></div>
      <div class="tile"><span class="v">${opens}</span><span class="k">abre</span></div>
      <div class="tile ${isCrit ? "alert" : ""}">${planTile}<span class="k">${isCrit ? "crítica" : "plan"}</span></div>
    </div>
    <div class="d-sec req"><h4>Pide</h4><div class="chips">${c.req.length ? c.req.map(chip).join("") : `<span class="none">${c.uvReq ? `${c.uvReq} UV` : "Nada"}</span>`}</div></div>
    <div class="d-sec open"><h4>Abre</h4><div class="chips">${UNLOCKS[id].length ? UNLOCKS[id].map(chip).join("") : `<span class="none">Nada</span>`}</div></div>
    ${c.uvReq ? `<div class="d-sec uv"><h4>UV</h4><div class="meter"><i style="width:${Math.min(100, (P.uvNow / c.uvReq) * 100)}%"></i></div><div class="meter-k">${P.uvNow} / ${c.uvReq}</div></div>` : ""}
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
  const remaining = P.req.filter((id) => !P.done.has(id));
  const n = remaining.length ? P.result.terms.length : 0;
  countTo($("#v-cycles"), n);
  swapText($("#v-grad"), n ? cycleLabel(store.start, n - 1) : "¡Listo!");

  const data = Array.from({ length: 8 }, (_, i) => plan({ done: P.done, required: P.req, perCycle: i + 1 }).terms.length);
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
  $("#opt-tramite").checked = store.countTramite;

  const sug = new Set(P.auto.terms[0] || []);
  const impact = delayImpact({ done: P.done, required: P.req, perCycle: store.perCycle, candidates: P.candidates });
  const reqSet = new Set(P.req);
  const list = [...P.candidates].sort((a, b) => impact[b] - impact[a] || sug.has(b) - sug.has(a) || P.H[b] - P.H[a] || a.localeCompare(b));
  const picker = $("#picker");
  picker.innerHTML = list.length ? list.map((id, i) => {
    const opens = [...descendants(id)].filter((x) => reqSet.has(x) && !P.done.has(x)).length;
    const on = P.pick.includes(id);
    return `<button class="pick ${on ? "on" : ""} ${!P.pick.length && sug.has(id) ? "sug" : ""}" data-pick="${id}" style="--i:${i}">
      <span class="code">${id}</span><span class="name">${esc(BY_ID[id].name)}</span>
      <span class="badges">${impact[id] > 0 ? `<span class="badge crit" title="Si la pospones te atrasas">+${impact[id]}</span>` : ""}${opens ? `<span class="badge open" title="Materias que abre">↗${opens}</span>` : ""}</span></button>`;
  }).join("") : `<span class="empty">Nada disponible</span>`;
  const sigP = list.join();
  if (ui.sig.picker !== sigP) { ui.sig.picker = sigP; replay(picker, "anim"); }

  const pill = $("#pick-count");
  const delay = P.pick.length ? P.result.terms.length - P.auto.terms.length : 0;
  pill.textContent = P.pick.length ? `${P.pick.length} · ${P.pick.length * 4} UV${delay > 0 ? ` · +${delay} ciclo${delay > 1 ? "s" : ""}` : ""}` : `sugerencia · ${sug.size}`;
  pill.classList.toggle("delay", delay > 0);

  const tl = $("#timeline");
  tl.innerHTML = P.result.terms.map((t, i) => `
    <div class="term ${i === 0 && P.pick.length ? "mine" : ""} ${i === P.result.terms.length - 1 ? "last" : ""}" style="--i:${i}">
      <div class="term-head"><span class="lbl">${cycleLabel(store.start, i)}</span><span class="n">${t.length}</span></div>
      ${t.map((id) => `<button class="tchip ${P.crit.has(id) ? "crit" : ""}" data-go="${id}"><span class="code">${id}</span><span class="name">${esc(BY_ID[id].name)}</span></button>`).join("")}
    </div>`).join("") || `<span class="empty">Pénsum completo ✦</span>`;
  const sigT = JSON.stringify(P.result.terms);
  if (ui.sig.tl !== sigT) { ui.sig.tl = sigT; replay(tl, "anim"); }
}

/* ───────── Avance ───────── */
function renderAvance() {
  const a = ids((s) => s === "A").length, c = ids((s) => s === "C").length, t = ids((s) => s === "T").length;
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
  if (ui.tab === "avance") renderAvance();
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
  if (b) { store.start.term = +b.dataset.term; save(); render(); }
});
$(".stepper").addEventListener("click", (e) => {
  const b = e.target.closest("[data-year]");
  if (b) { store.start.year = Math.min(2040, Math.max(2020, store.start.year + +b.dataset.year)); save(); render(); }
});
$("#track").addEventListener("click", (e) => {
  const b = e.target.closest("[data-track]");
  if (b) { store.track = b.dataset.track; store.nextPick = []; save(); render(); }
});
$("#opt-cursando").addEventListener("change", (e) => { store.assumeCursando = e.target.checked; store.nextPick = []; save(); render(); });
$("#opt-tramite").addEventListener("change", (e) => { store.countTramite = e.target.checked; store.nextPick = []; save(); render(); });
$("#picker").addEventListener("click", (e) => {
  const b = e.target.closest("[data-pick]");
  if (!b) return;
  const cands = compute().candidates;
  const set = new Set(store.nextPick.filter((x) => cands.includes(x)));
  const id = b.dataset.pick;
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
const extractor = `const m=document.getElementById('materia'),e=document.getElementById('estado');if(!m||!e){alert('Abre la página Pénsum del portal UDB (EstudiantesPlus → Pénsum).')}else{const a=m.value.split(','),s=e.value.split(','),o=[];a.forEach((c,i)=>{const t=(s[i]||'').trim();if(t==='A')o.push(c.trim()+'.A');else if(t==='I')o.push(c.trim()+'.C')});const u='${SITE}#import='+o.join(',');console.log(u);window.open(u,'_blank')}`;
$("#bookmarklet").href = "javascript:(()=>{" + extractor + "})()";
$("#bookmarklet").addEventListener("click", (e) => { e.preventDefault(); toast("Arrástralo a tu barra de marcadores"); });
$("#copy-snippet").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(extractor); toast("Copiado · pégalo en la consola del portal"); } catch { toast("No se pudo copiar"); }
});
$("#copy-link").addEventListener("click", async () => {
  const url = SITE + "#import=" + Object.entries(store.status).map(([id, s]) => `${id}.${s}`).join(",") + (store.track ? `&ruta=${store.track}` : "");
  try { await navigator.clipboard.writeText(url); toast("Enlace copiado"); } catch { prompt("Copia este enlace:", url); }
});
$("#reset").addEventListener("click", () => {
  if (!confirm("¿Borrar tu avance?")) return;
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
  if (!Object.keys(status).length) return toast("El enlace no trae materias");
  const cnt = (x) => Object.values(status).filter((s) => s === x).length;
  const banner = $("#import-banner");
  banner.innerHTML = `<span>Importar <b>${cnt("A")}</b> aprobadas · <b>${cnt("C")}</b> cursando${cnt("T") ? ` · <b>${cnt("T")}</b> trámite` : ""}</span><span class="sp"></span>
    <button class="btn" data-apply>Aplicar</button><button class="btn ghost" data-dismiss>✕</button>`;
  banner.hidden = false;
  banner.onclick = (e) => {
    if (e.target.closest("[data-apply]")) {
      const keepT = Object.fromEntries(Object.entries(store.status).filter(([id, s]) => s === "T" && !status[id]));
      store.status = { ...keepT, ...status };
      store.track = ruta || Object.keys(store.status).map(trackOf).find(Boolean)?.id || store.track;
      store.nextPick = [];
      save(); render(); toast("Avance importado ✓");
      banner.hidden = true;
    } else if (e.target.closest("[data-dismiss]")) banner.hidden = true;
  };
}

/* ───────── Inicio ───────── */
buildMap();
buildBars();
readImport();
render();
moveInk();
addEventListener("resize", () => { clearTimeout(drawEdges.t); drawEdges.t = setTimeout(() => { drawEdges(); moveInk(); }, 120); });
addEventListener("hashchange", readImport);
document.fonts?.ready.then(() => { drawEdges(); moveInk(); });
setTimeout(drawEdges, 1700);
window.__ruta = { setTab, select };
