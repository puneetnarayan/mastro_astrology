import { describe, expect, it } from 'vitest';
import { vimshottari } from '@/lib/astro/analysis';
import { computeChart, tropical } from '@/lib/astro/engine';
import { ask, check } from '@/lib/astro/question';
import { QUESTION_KEYS, luck, midRanks, plateaus } from '@/lib/astro/questions';
import { DEFAULT_SETTINGS as S, arc, pointLabel, signName } from '@/lib/astro/types';
import { birth } from './helpers';

const b = birth({ year: 1985, month: 2, day: 11, hour: 6, minute: 30, tz: 'Asia/Kolkata', lat: 28.65, lon: 77.23 });
const jdOf = (y: number, m = 1, d = 1) => Date.UTC(y, m - 1, d) / 86400000 + 2440587.5;
const input = { birth: b, relocate: null, settings: S, question: 'marriage' as const, from: jdOf(2026), years: 5, margin: 10 };

describe('event questions', () => {
  const r = ask(input);
  it('ranks periods by agreement, then rarity', () => {
    for (const x of [r.western, r.vedic]) {
      expect(x.windows.length).toBeGreaterThan(0);
      x.windows.forEach((w, i) => {
        expect(new Set(w.reasons.map((z) => z.layer)).size).toBe(w.count); expect(w.count).toBeGreaterThan(1);
        expect(w.best).toBeGreaterThanOrEqual(w.from); expect(w.best).toBeLessThanOrEqual(w.to); expect(w.tried).toBe(4);
        w.triggers.forEach((t) => { expect(t.jd).toBeGreaterThanOrEqual(w.from); expect(t.jd).toBeLessThanOrEqual(w.to); });
        const p = x.windows[i - 1]; if (p) expect(p.count > w.count || (p.count === w.count && p.share <= w.share)).toBe(true);
      });
    }
  });
  it('gives reasons that hold when worked out again', () => {
    const v = computeChart(b, { ...S, zodiac: 'sidereal' }), moon = v.points.find((p) => p.key === 'moon')!.lon, dasha = vimshottari(moon, v.time.jdUt), w = computeChart(b, S);
    let seen = 0;
    for (const x of r.vedic.windows) for (const z of x.reasons.filter((q) => q.layer === 1)) { const a = dasha.flatMap((m) => m.sub).find((p) => x.best >= p.start && x.best < p.end)!; expect(z.text).toContain(`Antardasha of ${a.lord === 'node' ? 'Rahu' : a.lord === 'southNode' ? 'Ketu' : pointLabel(a.lord)}`); seen++; }
    for (const x of r.western.windows) for (const z of x.reasons.filter((q) => q.text.startsWith('Transiting Jupiter conjunct the 7th'))) { expect(Math.abs(arc(tropical(x.best, 5)!.lon, w.cusps![6]))).toBeLessThanOrEqual(1); seen++; }
    expect(seen).toBeGreaterThan(1);
  });
  it('starts profection years on the birthday from the rising sign', () => {
    const asc = Math.floor(computeChart(b, S).asc! / 30), age = 42;
    const y = ask({ ...input, from: jdOf(1985 + age, 2, 14), years: 1, margin: 0 }).western, seventh = Math.floor(computeChart(b, S).cusps![6] / 30);
    expect((asc + age) % 12).toBe(seventh); expect(y.windows.flatMap((w) => w.reasons).some((z) => z.text.startsWith(`Year of ${signName(seventh)}`))).toBe(true);
  });
  it('answers every question and does not depend on display settings', () => {
    for (const question of QUESTION_KEYS) expect(ask({ ...input, question, years: 1, margin: 0 }).vedic.base.every((x) => x >= 0 && x < 0.95)).toBe(true);
    expect(ask({ ...input, settings: { ...S, bodies: ['sun'], zodiac: 'sidereal', forecast: { ...S.forecast, saConverse: true } } })).toEqual(r);
  });
  it('needs a birth time', () => { expect(() => ask({ ...input, birth: { ...b, timeKnown: false } })).toThrow('birth time'); });
});

describe('life event check', () => {
  it('ranks ties at the middle', () => { expect(midRanks([1, 1, 2, 3])).toEqual([0.25, 0.25, 0.625, 0.875]); });
  it('measures luck', () => { const p = midRanks([0, 0, 0, 0, 0, 0, 0, 0, 0, 1]); expect(luck([p[9]], [p])).toBeCloseTo(0.1, 2); expect(luck([p[9], p[9]], [p, p])).toBeCloseTo(0.01, 2); expect(luck([p[0]], [p])).toBe(1); });
  it('finds and joins plateaus', () => { const n = [1, 2, 3, 3, 2, 1, 2, 2, 1]; expect(plateaus(n.map((_, i) => i * 30), n)).toEqual([{ a: 2, b: 3, n: 3 }, { a: 6, b: 7, n: 2 }]); expect(plateaus([0, 3, 6, 9], [2, 1, 2, 0])).toEqual([{ a: 0, b: 2, n: 2 }]); });
  it('is fair: random events are seldom called better than chance', () => {
    let s = 5, low = 0, sum = 0; const rnd = (n: number) => (s = (s * 16807) % 2147483647) % n, N = 12;
    for (let i = 0; i < N; i++) {
      const c = birth({ ...b, year: 1940 + rnd(50), month: 1 + rnd(12), hour: rnd(24) });
      const k = check(c, null, S, Array.from({ length: 10 }, (_, j) => ({ id: `${j}`, question: QUESTION_KEYS[rnd(2)], jd: jdOf(c.year + 25 + rnd(10), 1 + rnd(12), 1 + rnd(28)) })));
      for (const x of [k.western, k.vedic]) { low += +(x.luck < 0.05); sum += x.mean / N / 2; }
    }
    expect(low).toBeLessThanOrEqual(5); expect(sum).toBeGreaterThan(0.42); expect(sum).toBeLessThan(0.58);
  });
  it('refuses an event before the birth', () => { expect(() => check(b, null, S, [{ id: 'x', question: 'job', jd: jdOf(1980) }])).toThrow('before the birth'); });
});
