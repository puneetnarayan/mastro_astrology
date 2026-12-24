import { ASPECTS, ASPECT_KEYS, BODIES, arc, type Aspect, type BodyKey, type Point, type PointKey, type Settings } from './types';

const isAngle = (k: PointKey) => !(k in BODIES);
const factor = (k: PointKey, s: Settings) => (isAngle(k) ? s.factors.fast : s.factors[BODIES[k as BodyKey].speed]);

/** Pairs whose geometry is fixed by definition carry no information. */
const skip = (a: PointKey, b: PointKey) => (isAngle(a) && isAngle(b)) || (a === 'node' && b === 'southNode') || (a === 'southNode' && b === 'node');

export function findAspects(points: Point[], s: Settings): Aspect[] {
  const out: Aspect[] = [];
  for (let i = 0; i < points.length; i++) for (let j = i + 1; j < points.length; j++) {
    const p = points[i], q = points[j];
    if (skip(p.key, q.key)) continue;
    const signed = arc(p.lon, q.lon), sep = Math.abs(signed);
    // "Slowest point" factor: the smaller of the two, as slower groups have smaller factors by default.
    const rank = { fast: 0, mars: 1, medium: 2, slow: 3 } as const;
    const grp = (k: PointKey) => (isAngle(k) ? 0 : rank[BODIES[k as BodyKey].speed]);
    const f = s.orbMode === 'angle' ? 1 : factor(grp(q.key) > grp(p.key) ? q.key : p.key, s);
    let best: Aspect | null = null;
    for (const type of ASPECT_KEYS) {
      if (!s.orbs[type].show) continue;
      const diff = sep - ASPECTS[type].angle, orb = Math.abs(diff);
      if (orb > s.orbs[type].orb * f || (best && best.orb <= orb)) continue;
      // Angles move with the clock, not with a daily speed: no applying/separating for them.
      const rate = (q.speed - p.speed) * Math.sign(signed || 1);
      best = { a: p.key, b: q.key, type, angle: sep, orb, applying: isAngle(p.key) || isAngle(q.key) ? null : diff * rate < 0 };
    }
    if (best) out.push(best);
  }
  return out;
}
