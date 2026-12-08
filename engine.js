// Motor de cálculo: requisitos, cadenas, estados y planificación por ciclos.
import { COURSES, TRACKS } from "./data.js?v=202612081353";

export const BY_ID = Object.fromEntries(COURSES.map((c) => [c.id, c]));

// Materias que se abren directamente al aprobar cada una.
export const UNLOCKS = Object.fromEntries(COURSES.map((c) => [c.id, []]));
for (const c of COURSES) for (const r of c.req) UNLOCKS[r].push(c.id);

export function ancestors(id, acc = new Set()) {
  for (const r of BY_ID[id].req) {
    if (!acc.has(r)) { acc.add(r); ancestors(r, acc); }
  }
  return acc;
}

export function descendants(id, acc = new Set()) {
  for (const d of UNLOCKS[id]) {
    if (!acc.has(d)) { acc.add(d); descendants(d, acc); }
  }
  return acc;
}

export function trackOf(id) {
  return TRACKS.find((t) => t.pair.includes(id)) || null;
}

/** Materias que cuentan para graduarse según la ruta de seminario elegida. */
export function requiredIds(trackId) {
  const t = TRACKS.find((x) => x.id === trackId) || TRACKS[0];
  return COURSES.filter((c) => !c.group || t.pair.includes(c.id)).map((c) => c.id);
}

export const uvOf = (id) => BY_ID[id].uv;
export const sumUV = (ids) => [...ids].reduce((s, id) => s + uvOf(id), 0);

export function canTake(id, doneSet, uvDone) {
  const c = BY_ID[id];
  if (doneSet.has(id)) return false;
  if (!c.req.every((r) => doneSet.has(r))) return false;
  if (c.uvReq && uvDone < c.uvReq) return false;
  return true;
}

/**
 * Equivalencias pendientes («Equiv. (P)»): no se cursan, pero solo valen como
 * aprobadas cuando todos sus prerrequisitos están aprobados. Las activa en cadena.
 */
export function activate(doneSet, equiv) {
  let changed = true;
  const activated = [];
  while (changed) {
    changed = false;
    for (const id of equiv) {
      if (!doneSet.has(id) && BY_ID[id].req.every((r) => doneSet.has(r))) {
        doneSet.add(id); activated.push(id); changed = true;
      }
    }
  }
  return activated;
}

/**
 * Altura = cuántos ciclos seguidos necesitas como mínimo para terminar
 * esta materia y todo lo que depende de ella. Una equivalencia pendiente
 * no suma ciclo: se activa sola.
 */
export function heights(required, doneSet, equiv = new Set()) {
  const req = new Set(required);
  const memo = {};
  const h = (id) => {
    if (memo[id] != null) return memo[id];
    let m = 0;
    for (const d of UNLOCKS[id]) if (req.has(d) && !doneSet.has(d)) m = Math.max(m, h(d));
    return (memo[id] = (equiv.has(id) ? 0 : 1) + m);
  };
  const out = {};
  for (const id of required) if (!doneSet.has(id)) out[id] = h(id);
  return out;
}

function openCount(id, required, doneSet) {
  const req = new Set(required);
  return [...descendants(id)].filter((d) => req.has(d) && !doneSet.has(d)).length;
}

/**
 * Plan voraz por prioridad: primero la cadena más larga, luego la que más abre,
 * luego el nivel más bajo. `forced` fija las materias del primer ciclo.
 * `equiv` son equivalencias pendientes: no ocupan cupo y se activan al cumplir requisitos.
 */
export function plan({ done, required, perCycle, forced = null, exclude = null, equiv = [], fixed = [], uvFactor = 1 }) {
  const doneSet = new Set(done);
  const eq = new Set([...equiv].filter((id) => !doneSet.has(id)));
  activate(doneSet, eq);
  let uv = sumUV(doneSet);
  const H = heights(required, doneSet, eq);
  const O = Object.fromEntries(required.map((id) => [id, openCount(id, required, doneSet)]));
  const prio = (a, b) =>
    H[b] - H[a] || O[b] - O[a] || BY_ID[a].level - BY_ID[b].level || a.localeCompare(b);

  const rem = new Set(required.filter((id) => !doneSet.has(id) && !eq.has(id)));
  const terms = [];
  const activations = [];
  while (rem.size && terms.length < 40) {
    const avail = [...rem].filter((id) => canTake(id, doneSet, uv * uvFactor)).sort(prio);
    let pick;
    if (terms.length === 0 && forced && forced.length) {
      pick = forced.filter((id) => avail.includes(id));
    } else {
      // Las inscritas van sí o sí en el primer ciclo; el resto se completa por prioridad.
      const fix = terms.length === 0 ? fixed.filter((id) => avail.includes(id)) : [];
      const rest = avail.filter((id) => !fix.includes(id) && !(terms.length === 0 && id === exclude));
      pick = [...fix, ...rest.slice(0, Math.max(0, perCycle - fix.length))];
    }
    if (!pick.length) {
      if (terms.length === 0 && (forced?.length || exclude)) { terms.push([]); activations.push([]); continue; }
      return { terms, activations, stuck: [...rem], heights: H };
    }
    terms.push(pick);
    for (const id of pick) { doneSet.add(id); rem.delete(id); uv += uvOf(id); }
    const act = activate(doneSet, eq);
    act.forEach((id) => (uv += uvOf(id)));
    activations.push(act);
  }
  return { terms, activations, stuck: [...rem], heights: H };
}

/** Cuántos ciclos extra cuesta dejar cada materia disponible fuera del próximo ciclo. */
export function delayImpact({ done, required, perCycle, candidates, equiv = [], fixed = [], uvFactor = 1 }) {
  const base = plan({ done, required, perCycle, equiv, fixed, uvFactor }).terms.length;
  const out = {};
  for (const id of candidates) {
    out[id] = plan({ done, required, perCycle, exclude: id, equiv, fixed, uvFactor }).terms.length - base;
  }
  return out;
}

export function lowerBound(required, doneSet, perCycle) {
  const rem = required.filter((id) => !doneSet.has(id));
  if (!rem.length) return 0;
  const H = heights(required, doneSet);
  return Math.max(Math.ceil(rem.length / perCycle), ...Object.values(H));
}

// Campus Virtual: tres módulos por año (01, 02, 03), como en el portal.
export const PER_YEAR = 3;
export function cycleLabel(start, offset) {
  const idx = start.year * PER_YEAR + (start.term - 1) + offset;
  const year = Math.floor(idx / PER_YEAR);
  const term = (idx % PER_YEAR) + 1;
  return `0${term}-${year}`;
}

export const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
