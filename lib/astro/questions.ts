/** Event questions: what each question looks at. Client safe. The rules are traditional in kind, but the selection is our own. */
import type { Trad } from './analysis';

/** Change this when a rule changes: results of the life event check are only comparable within one set of rules. */
export const RULES = 1;
export const QUESTIONS = {
  marriage: { label: 'Marriage or partnership', house: 7, west: ['venus'], vedic: ['venus', 'jupiter'] },
  children: { label: 'Birth of a child', house: 5, west: ['jupiter', 'moon'], vedic: ['jupiter'] },
  job: { label: 'New job or promotion', house: 10, west: ['sun'], vedic: ['sun', 'saturn'] },
  property: { label: 'Buying a home or moving house', house: 4, west: ['moon'], vedic: ['mars', 'moon'] },
  travel: { label: 'Long journey or moving abroad', house: 9, west: ['jupiter', 'mercury'], vedic: ['node', 'jupiter'] },
  study: { label: 'Starting or finishing studies', house: 9, west: ['mercury'], vedic: ['mercury', 'jupiter'] },
} as const satisfies Record<string, { label: string; house: number; west: readonly Trad[]; vedic: readonly (Trad | 'node')[] }>;
export type QuestionKey = keyof typeof QUESTIONS;
export const QUESTION_KEYS = Object.keys(QUESTIONS) as [QuestionKey, ...QuestionKey[]];
export const WEST_LAYERS = ['Profection', 'Firdar', 'Progressions', 'Solar arc', 'Slow transits'];
export const VEDIC_LAYERS = ['Mahadasha', 'Antardasha', 'Jupiter transit', 'Saturn transit'];

export type Tone = -1 | 0 | 1;
export type Reason = { layer: number; text: string; tone: Tone };
export type Window = { from: number; to: number; best: number; count: number; share: number; tone: number; reasons: Reason[]; holds: number; tried: number; triggers: { jd: number; to?: number; text: string }[] };
export type Reading = { names: string[]; base: number[]; condition: { text: string; tone: Tone }[]; ruler: string; windows: Window[]; strip: { jd: number; n: number }[] };
export type Answer = { western: Reading; vedic: Reading };
/** `rank`: share of the control dates that do worse than the event, counting ties as half. 0.5 is what chance gives on average. */
export type EventScore = { id: string; count: number; mean: number; rank: number; reasons: Reason[] };
export type CheckSide = { names: string[]; events: EventScore[]; mean: number; luck: number };
export type Check = { western: CheckSide; vedic: CheckSide };

/** Share of random draws whose mean rank is at least as high as the one seen. Seeded, so the same events always give the same answer. */
export function luck(ranks: number[], pools: number[][], draws = 20000): number {
  if (!ranks.length) return 1;
  let s = 20260101, n = 0; const seen = ranks.reduce((a, b) => a + b, 0) - 1e-9, rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < draws; i++) { let t = 0; for (const p of pools) t += p[Math.floor(rnd() * p.length)]; if (t >= seen) n++; }
  return (n + 1) / (draws + 1);
}
/** Rank of each value within its own list, 0 to 1, ties at the middle. */
export function midRanks(v: number[]): number[] {
  const m = new Map<number, number>(); for (const x of v) m.set(x, (m.get(x) ?? 0) + 1);
  let below = 0; const r = new Map<number, number>();
  for (const x of [...m.keys()].sort((a, b) => a - b)) { const c = m.get(x)!; r.set(x, (below + c / 2) / v.length); below += c; }
  return v.map((x) => r.get(x)!);
}
/** Runs of dates where more methods agree than just before and after. Runs of equal height closer than `gap` days are joined. */
export function plateaus(jd: number[], n: number[], gap = 15, least = 2): { a: number; b: number; n: number }[] {
  const runs: { a: number; b: number; n: number }[] = [];
  n.forEach((x, i) => { const r = runs.at(-1); if (r && r.n === x) r.b = i; else runs.push({ a: i, b: i, n: x }); });
  const out: typeof runs = [];
  runs.forEach((r, i) => {
    if (r.n < least || (runs[i - 1]?.n ?? -1) > r.n || (runs[i + 1]?.n ?? -1) > r.n) return;
    const p = out.at(-1);
    if (p && p.n === r.n && jd[r.a] - jd[p.b] <= gap && Math.max(...n.slice(p.b, r.a + 1)) === r.n) p.b = r.b; else out.push({ ...r });
  });
  return out;
}
