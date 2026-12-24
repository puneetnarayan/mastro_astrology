import { ASPECTS, ASPECT_KEYS, BODIES, arc, type Aspect, type BodyKey, type Point, type PointKey, type Settings } from './types';

const isAngle = (k: PointKey) => !(k in BODIES);
const factor = (k: PointKey, s: Settings) => (isAngle(k) ? s.factors.fast : s.factors[BODIES[k as BodyKey].speed]);

/** Pairs whose geometry is fixed by definition carry no information. */
const skip = (a: PointKey, b: PointKey) => (isAngle(a) && isAngle(b)) || (a === 'node' && b === 'southNode') || (a === 'southNode' && b === 'node');

const RANK = { fast: 0, mars: 1, medium: 2, slow: 3 } as const;
const group = (k: PointKey) => (isAngle(k) ? 0 : RANK[BODIES[k as BodyKey].speed]);

/** Tightest aspect between two points. `rate` is the change of the arc a->b in degrees per unit time, or null when unknown. */
function match(a: PointKey, b: PointKey, lonA: number, lonB: number, rate: number | null, orbs: Settings['orbs'], s: Settings): Aspect | null {
  const signed = arc(lonA, lonB), sep = Math.abs(signed);
  // "Slowest point" factor: the smaller of the two, as slower groups have smaller factors by default.
  const f = s.orbMode === 'angle' ? 1 : factor(group(b) > group(a) ? b : a, s);
  let best: Aspect | null = null;
  for (const type of ASPECT_KEYS) {
    if (!orbs[type].show) continue;
    const diff = sep - ASPECTS[type].angle, orb = Math.abs(diff);
    if (orb > orbs[type].orb * f || (best && best.orb <= orb)) continue;
    best = { a, b, type, angle: sep, orb, applying: rate === null ? null : diff * rate * Math.sign(signed || 1) < 0 };
  }
  return best;
}

export function findAspects(points: Point[], s: Settings, orbs = s.orbs, still = false): Aspect[] {
  const out: Aspect[] = [];
  for (let i = 0; i < points.length; i++) for (let j = i + 1; j < points.length; j++) {
    const p = points[i], q = points[j];
    if (skip(p.key, q.key)) continue;
    // Angles move with the clock, not with a daily speed: no applying/separating for them.
    const m = match(p.key, q.key, p.lon, q.lon, still || isAngle(p.key) || isAngle(q.key) ? null : q.speed - p.speed, orbs, s);
    if (m) out.push(m);
  }
  return out;
}

/** Aspects from a moving wheel to the fixed natal points. `rate` gives a point's motion as the event date advances. */
export function crossAspects(ring: Point[], natal: Point[], rate: (p: Point) => number | null, orbs: Settings['orbs'], s: Settings): Aspect[] {
  return ring.flatMap((p) => natal.flatMap((n) => {
    const r = rate(p), m = match(p.key, n.key, p.lon, n.lon, r === null ? null : -r, orbs, s);
    return m ? [m] : [];
  }));
}
