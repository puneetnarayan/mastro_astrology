/** Forecast curves: transits scored by theme. Runs in the browser. The themes, weights and scores are our own; Mastro's guide gives the principle of its ratings (occurrences and rarity of keywords) but not the data. */
import { z } from 'zod';
import { midpoints, offMod } from './analysis';
import { ASPECTS, BODIES, arc, birthSchema, momentSchema, placeSchema, settingsSchema, type AspectKey, type BodyKey, type Point, type PointKey } from './types';

export const STEP_UNITS = ['hour', 'day', 'week', 'month', 'year'] as const;
export const MAX_STEPS = 1500;
export const curveRunSchema = z.object({
  birth: birthSchema, relocate: placeSchema.nullable(), settings: settingsSchema, from: momentSchema, unit: z.enum(STEP_UNITS), every: z.number().int().min(1).max(100), count: z.number().int().min(2).max(MAX_STEPS),
  aspectOrb: z.number().min(0.1).max(5), midpointOrb: z.number().min(0).max(2), moon: z.boolean(),
});
export type CurveRun = z.infer<typeof curveRunSchema>;
/** Longitudes of the transiting bodies: one row for each date. */
export type Track = { keys: BodyKey[]; jd: number[]; lon: (number | null)[][] };

type W = Partial<Record<PointKey, number>>;
export const THEMES: { id: string; name: string; w: W }[] = [
  { id: 'love', name: 'Love and relationships', w: { venus: 3, moon: 2, mars: 1, sun: 1, asc: 1 } },
  { id: 'home', name: 'Home and family', w: { moon: 3, mc: 2, saturn: 1, sun: 1, venus: 1 } },
  { id: 'career', name: 'Work and career', w: { mc: 3, saturn: 2, sun: 2, jupiter: 1, mars: 1 } },
  { id: 'money', name: 'Money and resources', w: { venus: 2, jupiter: 3, saturn: 1, pluto: 1 } },
  { id: 'energy', name: 'Vitality and energy', w: { sun: 3, mars: 3, asc: 2, jupiter: 1 } },
  { id: 'learning', name: 'Learning and communication', w: { mercury: 3, jupiter: 1, uranus: 1, node: 1, moon: 1 } },
  { id: 'travel', name: 'Travel and wider horizons', w: { jupiter: 3, mercury: 2, uranus: 1, sun: 1 } },
  { id: 'change', name: 'Change and independence', w: { uranus: 3, pluto: 1, mars: 1, asc: 1, sun: 1 } },
  { id: 'duty', name: 'Responsibility and limits', w: { saturn: 3, sun: 1, moon: 1, mc: 1, asc: 1 } },
  { id: 'conflict', name: 'Conflict and pressure', w: { mars: 3, pluto: 2, saturn: 1, uranus: 1, sun: 1 } },
  { id: 'creative', name: 'Creativity and imagination', w: { neptune: 2, venus: 2, sun: 1, moon: 1, mercury: 1 } },
  { id: 'inner', name: 'Inner life', w: { neptune: 3, moon: 2, chiron: 1, pluto: 1, node: 1 } },
];
const ASPECT_WEIGHT: Partial<Record<AspectKey, number>> = { conjunction: 1, opposition: 0.9, square: 0.9, trine: 0.75, sextile: 0.5, semisquare: 0.4, sesquiquadrate: 0.4, quincunx: 0.4 };
const SPEED_WEIGHT = { fast: 0.5, mars: 0.7, medium: 0.9, slow: 1 } as const;
/** Easy (+) or difficult (-), used for conjunctions and midpoints. */
const NATURE: W = { venus: 1, jupiter: 1, sun: 0.3, moon: 0, mercury: 0, mars: -0.5, saturn: -0.7, uranus: -0.2, neptune: -0.2, pluto: -0.5, chiron: -0.4 };

export type Factor = { key: BodyKey; to: PointKey; with: PointKey | null; angle: number; type: AspectKey | null; orb: number; strength: number; tone: number };
/** Every transit within orb at one date. `strength` is the same for all themes. */
export function factors(lon: (number | null)[], keys: BodyKey[], natal: Point[], mids: ReturnType<typeof midpoints>, aspectOrb: number, midpointOrb: number): Factor[] {
  const out: Factor[] = [], nat = (k: PointKey) => NATURE[k] ?? 0;
  keys.forEach((key, i) => {
    const x = lon[i];
    if (x === null) return;
    const sw = key === 'moon' ? 0.3 : SPEED_WEIGHT[BODIES[key].speed];
    for (const n of natal) {
      const angle = Math.abs(arc(x, n.lon));
      for (const type in ASPECT_WEIGHT) {
        const a = ASPECTS[type as AspectKey], orb = Math.abs(angle - a.angle);
        if (orb <= aspectOrb) out.push({ key, to: n.key, with: null, type: type as AspectKey, angle: a.angle, orb, strength: sw * ASPECT_WEIGHT[type as AspectKey]! * (1 - orb / aspectOrb), tone: a.nature === 'H' ? 1 : a.nature === 'D' ? -1 : (nat(key) + nat(n.key)) / 2 });
      }
    }
    if (midpointOrb > 0) for (const m of mids) {
      const off = offMod(x - m.lon, 45), orb = Math.abs(off);
      if (orb <= midpointOrb) out.push({ key, to: m.a, with: m.b, type: null, angle: Math.round(Math.abs(arc(m.lon, x - off))), orb, strength: 0.5 * sw * (1 - orb / midpointOrb), tone: (nat(key) + nat(m.a) + nat(m.b)) / 3 });
    }
  });
  return out;
}
/** Share of a factor that belongs to a theme, 0 to 1: every point involved must belong to it. */
export function relevance(f: Factor, w: W): number {
  const a = w[f.key] ?? 0, b = w[f.to] ?? 0, c = f.with ? w[f.with] ?? 0 : null;
  return c === null ? Math.sqrt(a * b) / 3 : Math.cbrt(a * b * c) / 3;
}
export type Curve = { id: string; name: string; score: number[]; mood: number[] };
/** Points used from the natal chart: the South Node and Vertex repeat other points or are too uncertain. */
export const curvePoints = (pts: Point[]) => pts.filter((p) => p.key !== 'southNode' && p.key !== 'vertex');
export const factorsAt = (t: Track, i: number, natal: Point[], r: Pick<CurveRun, 'aspectOrb' | 'midpointOrb'>) => { const n = curvePoints(natal); return factors(t.lon[i], t.keys, n, midpoints(n), r.aspectOrb, r.midpointOrb); };

/** Score 100 would be one exact conjunction by a slow planet between the two leading points of a theme. */
export function curves(t: Track, natal: Point[], r: Pick<CurveRun, 'aspectOrb' | 'midpointOrb'>): Curve[] {
  const n = curvePoints(natal), mids = midpoints(n), out = THEMES.map((x) => ({ id: x.id, name: x.name, score: [] as number[], mood: [] as number[] }));
  for (const lon of t.lon) {
    const fs = factors(lon, t.keys, n, mids, r.aspectOrb, r.midpointOrb);
    THEMES.forEach((th, i) => {
      let sum = 0, tone = 0;
      for (const f of fs) { const v = f.strength * relevance(f, th.w); sum += v; tone += v * f.tone; }
      out[i].score.push(Math.round(sum * 1000) / 10); out[i].mood.push(sum ? tone / sum : 0);
    });
  }
  return out;
}
export type Peak = { i: number; jd: number; score: number; mood: number };
/** Highest local maxima, at least `gap` days apart. The first and last dates count only if the curve falls away from them. */
export function peaks(c: Pick<Curve, 'score' | 'mood'>, jd: number[], n: number, gap = 5): Peak[] {
  const s = c.score, all: Peak[] = [];
  for (let i = 0; i < s.length; i++) {
    if (s[i] <= 0 || (i > 0 && s[i - 1] >= s[i])) continue;
    let j = i; while (j + 1 < s.length && s[j + 1] === s[i]) j++;
    if (j + 1 < s.length && s[j + 1] > s[i]) continue;
    all.push({ i, jd: jd[i], score: s[i], mood: c.mood[i] });
  }
  const out: Peak[] = [];
  for (const p of all.sort((a, b) => b.score - a.score || a.jd - b.jd)) { if (out.length === n) break; if (out.every((q) => Math.abs(q.jd - p.jd) > gap - 1e-6)) out.push(p); }
  return out;
}
