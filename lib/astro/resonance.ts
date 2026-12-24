/** Resonances and repetitions between the natal chart and another wheel, and parallels. Runs in the browser. */
import { ASPECTS, ASPECT_KEYS, BODIES, arc, type AspectKey, type BodyKey, type Method, type Point, type PointKey, type Settings } from './types';

/** Factors by speed of the slower point, as given in Mastro's guide: Mars counts as fast here. */
const FACTOR = { fast: 1, mars: 1, medium: 0.75, slow: 0.5 } as const;
const factor = (k: PointKey) => (k in BODIES ? FACTOR[BODIES[k as BodyKey].speed] : 1);
const GROUP: Partial<Record<AspectKey, string>> = { opposition: 'tension', square: 'tension', semisquare: 'tension', sesquiquadrate: 'tension', trine: 'harmony', sextile: 'harmony', semisextile: 'adjustment', quincunx: 'adjustment' };

export type PairAspect = { type: AspectKey; orb: number };
export type Resonance = { a: PointKey; b: PointKey; kind: 'resonance' | 'repetition' | 'still'; natal: PairAspect | null; ring: PairAspect | null; natalAngle: number; ringAngle: number };
export const pairId = (a: PointKey, b: PointKey) => (a < b ? `${a}|${b}` : `${b}|${a}`);

function aspectOf(angle: number, orbs: Settings['orbs'], limit: (t: AspectKey) => number): PairAspect | null {
  let best: PairAspect | null = null;
  for (const type of ASPECT_KEYS) {
    const orb = Math.abs(angle - ASPECTS[type].angle);
    if (orbs[type].show && orb <= limit(type) && (!best || orb < best.orb)) best = { type, orb };
  }
  return best;
}
/** Directed wheels move every point by the same arc, so every pair keeps its natal angle and nothing can be compared. */
export const comparable = (m: Method) => m !== 'SA' && m !== 'PF' && m !== 'SD';

/** `own` gives the orbs that Preferences use inside each wheel. */
export function resonances(natal: Point[], ring: Point[], m: Method, s: Settings): Map<string, Resonance> {
  const out = new Map<string, Resonance>(), o = s.resonance;
  if (!comparable(m)) return out;
  const slow = m === 'SP' || m === 'TP', ringOrbs = m === 'TR' || m === 'SY' ? s.orbs : s.orbSets[m], by = new Map(ring.map((p) => [p.key, p]));
  const pts = natal.filter((p) => by.has(p.key));
  const planet = (a: PointKey, b: PointKey) => (s.orbMode === 'angle' ? 1 : Math.min(...[a, b].map((k) => (k in BODIES ? s.factors[BODIES[k as BodyKey].speed] : s.factors.fast))));
  pts.forEach((p, i) => pts.slice(i + 1).forEach((q) => {
    if ((!(p.key in BODIES) && !(q.key in BODIES)) || (/ode$/.test(p.key) && /ode$/.test(q.key))) return;
    const P = by.get(p.key)!, Q = by.get(q.key)!, f = Math.min(factor(p.key), factor(q.key)), own = planet(p.key, q.key);
    const natalAngle = Math.abs(arc(p.lon, q.lon)), ringAngle = Math.abs(arc(P.lon, Q.lon));
    const n = aspectOf(natalAngle, s.orbs, (t) => (o.force ? o.natalOrb * f : s.orbs[t].orb * own)), r = aspectOf(ringAngle, ringOrbs, (t) => (o.force ? o.ringOrb * f : ringOrbs[t].orb * own));
    const add = (kind: Resonance['kind']) => { out.set(pairId(p.key, q.key), { a: p.key, b: q.key, kind, natal: n, ring: r, natalAngle, ringAngle }); };
    const rep = o.repetitions && Math.abs(natalAngle - ringAngle) <= o.repOrb * f;
    const res = !!n && !!r && (o.rule === 'any' || n.type === r.type || (!!GROUP[n.type] && GROUP[n.type] === GROUP[r.type]));
    if (!rep && !res) return;
    // The Moon always counts as moving; Sun and Midheaven move together in progressions.
    const moved = (x: Point, y: Point) => x.key === 'moon' || Math.abs(arc(x.lon, y.lon)) > o.minMotion;
    const pair = pairId(p.key, q.key) === pairId('sun', 'mc');
    if (slow && (pair || (o.minMotion > 0 && !moved(p, P) && !moved(q, Q)))) return add('still');
    add(rep ? 'repetition' : 'resonance');
  }));
  return out;
}

export type Parallel = { a: PointKey; b: PointKey; contra: boolean; orb: number };
/** `same` when both lists are the same wheel. */
export function parallels(a: Point[], b: Point[], orb: number, same: boolean): Parallel[] {
  return a.flatMap((p, i) => (same ? b.slice(i + 1) : b).flatMap((q) => {
    if ((/ode$/.test(p.key) && /ode$/.test(q.key) && same)) return [];
    const x = Math.abs(p.dec - q.dec), y = Math.abs(p.dec + q.dec), o = Math.min(x, y);
    return o <= orb ? [{ a: p.key, b: q.key, contra: y < x, orb: o }] : [];
  })).sort((x, y) => x.orb - y.orb);
}
