import { BirthDataError } from './time';
import { track, MONTH, YEAR } from './forecast';
import { bodyId, computeChart, frameAt, instant, tropical } from './engine';
import { ASPECTS, BODIES, arc, isDated, norm360, pointLabel, type AspectKey, type Birth, type BodyKey, type Method, type Moment, type Place, type PointKey, type Settings } from './types';

type Fn = (jd: number) => number | null;
export type Hit = { jd: number; target: number };

/** Root of a function that changes sign between a and b. */
export function bisect(g: (t: number) => number, a: number, b: number): number {
  const up = g(a) < 0;
  for (let i = 0; i < 60 && Math.abs(b - a) > 1e-8; i++) { const m = (a + b) / 2; if (g(m) < 0 === up) a = m; else b = m; }
  return (a + b) / 2;
}
export const slope = (f: Fn, t: number, h: number) => { const a = f(t - h), b = f(t + h); return a === null || b === null ? null : arc(a, b); };

/** Next (dir 1) or previous (dir -1) moment when the longitude `f` reaches one of the targets. Turning points inside a step are handled. */
export function findCrossing(f: Fn, targets: number[], from: number, dir: 1 | -1, step: number, end: number): Hit | null {
  let t = from + dir * 3e-5, v = f(t), h = step / 500, k = slope(f, t, h);
  while (v !== null && k !== null && (end - t) * dir > 0) {
    const u = dir > 0 ? Math.min(t + step, end) : Math.max(t - step, end), w = f(u), k2 = slope(f, u, h);
    if (w === null || k2 === null) return null;
    const cuts = k * k2 < 0 ? [t, bisect((x) => slope(f, x, h) ?? 0, t, u), u] : [t, u];
    for (let i = 0; i + 1 < cuts.length; i++) {
      const [a, b] = [cuts[i], cuts[i + 1]], fa = i ? f(a)! : v, fb = i + 2 === cuts.length ? w : f(b)!;
      const hits = targets.flatMap((target) => {
        const ga = arc(target, fa), gb = arc(target, fb);
        return ga * gb <= 0 && Math.abs(ga) < 90 && Math.abs(gb) < 90 ? [{ jd: bisect((x) => arc(target, f(x) ?? target), a, b), target }] : [];
      }).sort((x, y) => (x.jd - y.jd) * dir);
      if (hits.length) return hits[0];
    }
    t = u; v = w; k = k2;
  }
  return null;
}
export function findStation(f: Fn, from: number, dir: 1 | -1, step: number, end: number): { jd: number; retro: boolean } | null {
  const h = step / 500;
  let t = from + dir * h * 2, k = slope(f, t, h);
  while (k !== null && (end - t) * dir > 0) {
    const u = t + dir * step, k2 = slope(f, u, h);
    if (k2 === null) return null;
    if (k * k2 < 0) return { jd: bisect((x) => slope(f, x, h) ?? 0, t, u), retro: dir > 0 ? k2 < 0 : k < 0 };
    t = u; k = k2;
  }
  return null;
}

/** Step short enough to separate two turning points of the body, in days of its own motion. */
export const ownStep = (key: PointKey, s: Settings) => (!(key in BODIES) ? 0.02 : key === 'moon' || (s.trueNode && /ode$/.test(key)) || (s.trueLilith && key === 'lilith') ? 0.5 : key === 'sun' || key === 'mercury' || key === 'venus' ? 2 : 5);

/** Search step and limit for a wheel, in days of the event date. */
export function range(m: Method, key: PointKey, jd0: number, from: number, dir: 1 | -1, s: Settings) {
  if (m === 'TR') return { step: ownStep(key, s), end: from + dir * (key in BODIES ? 300 * YEAR : 3) };
  const own = ownStep(key, s), quotidian = !(key in BODIES);
  const step = m === 'SP' ? (quotidian && s.forecast.spAngles !== '361' ? 1 : own) * YEAR : m === 'TP' ? (quotidian && s.forecast.tpAngles !== '361' ? 1 : own) * MONTH : YEAR / 2;
  return { step, end: dir > 0 ? jd0 + 130 * YEAR : jd0 };
}
export function stepped(m: Method, s: Settings) {
  if (m === 'SD' && !s.forecast.sdContinuous) throw new BirthDataError('Annual symbolic directions move in steps. Choose continuous motion in the options to search for a date.');
  if (m === 'TP' && s.forecast.tpType === 1) throw new BirthDataError('Type 1 tertiary progressions move in steps. Choose type 2 in the options to search for a date.');
}

export type Query =
  | { kind: 'aspect'; method: Method; key: PointKey; aspect: AspectKey; natal: PointKey }
  | { kind: 'degree'; method: Method; key: PointKey; lon: number }
  | { kind: 'sign' | 'house'; method: Method; key: PointKey }
  | { kind: 'phase'; phases: number[] }
  | { kind: 'station'; key: BodyKey | 'any' }
  | { kind: 'angle'; key: BodyKey; angle: 'asc' | 'dsc' | 'mc' | 'ic' };
export type Found = { jd: number; text: string };

export function search(q: Query, dir: 1 | -1, birth: Birth, relocate: Place | null, when: Moment, s: Settings): Found {
  const none = (why = 'No such date was found in the period searched') => new BirthDataError(why);
  const jd0 = instant(birth).jdUt, body = (key: BodyKey): Fn => { const id = bodyId(key, s), add = key === 'southNode' ? 180 : 0; return (jd) => { const r = tropical(jd, id); return r && r.lon + add; }; };
  if (q.kind === 'phase') {
    const moon = body('moon'), sn = body('sun'), hit = findCrossing((jd) => norm360(moon(jd)! - sn(jd)!), q.phases, when.jd, dir, 0.5, when.jd + dir * 40);
    if (!hit) throw none();
    return { jd: hit.jd, text: { 0: 'New Moon', 90: 'First quarter', 180: 'Full Moon', 270: 'Last quarter' }[hit.target]! };
  }
  if (q.kind === 'station') {
    const moving = (['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'chiron'] as BodyKey[]).filter((k) => (q.key === 'any' ? s.bodies.includes(k) : k === q.key));
    if (q.key !== 'any' && !moving.length) moving.push(q.key);
    const found = moving.flatMap((k) => { const r = findStation(body(k), when.jd, dir, ownStep(k, s), when.jd + dir * 5 * YEAR); return r ? [{ ...r, k }] : []; }).sort((a, b) => (a.jd - b.jd) * dir)[0];
    if (!found) throw none();
    return { jd: found.jd, text: `${pointLabel(found.k)} stationary ${found.retro ? 'retrograde' : 'direct'}` };
  }
  if (q.kind === 'angle') {
    const f = body(q.key), main = q.angle === 'asc' || q.angle === 'dsc' ? 'asc' : 'mc';
    const hit = findCrossing((jd) => { const x = f(jd); return x === null ? null : norm360(x - frameAt(jd, when.lat, when.lon, s)[main]); }, [q.angle === 'asc' || q.angle === 'mc' ? 0 : 180], when.jd, dir, 0.02, when.jd + dir * 3);
    if (!hit) throw none();
    return { jd: hit.jd, text: `${pointLabel(q.key)} on the ${{ asc: 'Ascendant', dsc: 'Descendant', mc: 'Midheaven', ic: 'Imum Coeli' }[q.angle]}` };
  }
  if (!isDated(q.method)) throw none('This wheel has a fixed date');
  stepped(q.method, s);
  const at = q.method === 'TR' ? when : relocate ?? birth, f = track(q.method, q.key, birth, at, s);
  if (!f) throw none('This point needs a birth time');
  let targets: number[], name: (t: number) => string;
  const natal = q.kind === 'aspect' || q.kind === 'house' ? computeChart(birth, s, relocate ?? birth) : null;
  if (q.kind === 'aspect') {
    const p = natal!.points.find((x) => x.key === q.natal);
    if (!p) throw none('That natal point is not shown in this chart');
    const a = ASPECTS[q.aspect].angle;
    targets = [...new Set([norm360(p.lon + a), norm360(p.lon - a)])];
    name = () => `${pointLabel(q.key)} ${ASPECTS[q.aspect].label.toLowerCase()} natal ${pointLabel(q.natal)}`;
  } else if (q.kind === 'degree') { targets = [norm360(q.lon)]; name = () => `${pointLabel(q.key)} at the chosen degree`; }
  else if (q.kind === 'sign') { targets = Array.from({ length: 12 }, (_, i) => i * 30); name = () => `${pointLabel(q.key)} changes sign`; }
  else {
    if (!natal!.cusps) throw none('Houses need a birth time');
    targets = natal!.cusps; name = (t) => `${pointLabel(q.key)} on the cusp of natal house ${natal!.cusps!.indexOf(t) + 1}`;
  }
  // Backwards from a date after birth, symbolic methods stop at birth.
  const { step, end } = range(q.method, q.key, jd0, when.jd, dir, s);
  const hit = findCrossing(f, targets, q.method === 'TR' ? when.jd : dir > 0 ? Math.max(when.jd, jd0) : Math.min(when.jd, jd0 + 130 * YEAR), dir, step, end);
  if (!hit) throw none(q.method === 'TR' ? undefined : 'Not reached within 130 years of life in that direction');
  return { jd: hit.jd, text: name(hit.target) };
}

/** The next `n` dates; fewer when the search period ends first. */
export function searchMany(q: Query, dir: 1 | -1, birth: Birth, relocate: Place | null, when: Moment, s: Settings, n: number): Found[] {
  const out: Found[] = [];
  let jd = when.jd;
  while (out.length < n) {
    try { const f = search(q, dir, birth, relocate, { ...when, jd }, s); out.push(f); jd = f.jd; } catch (e) { if (!out.length || !(e instanceof BirthDataError)) throw e; break; }
  }
  return out;
}
