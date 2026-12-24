import { describe, expect, it } from 'vitest';
import { computeChart } from '@/lib/astro/engine';
import { DEFAULT_SETTINGS as S } from '@/lib/astro/types';
import { HOUSE_TEXT, POINTS, SIGN_TEXT, WORDS, pairWords } from '@/lib/interpret/corpus';
import { entry, natalFactors, rate, standard, transitFactors, tree, validKey } from '@/lib/interpret/engine';
import { birth } from './helpers';

const c = computeChart(birth({ year: 1985, month: 2, day: 11, hour: 6, minute: 30, tz: 'Asia/Kolkata', lat: 28.65, lon: 77.23 }), S), all = { signs: true, houses: true, aspects: true, mids: true };
const fs = natalFactors(c.points, c.cusps, c.aspects, all);
describe('interpretation texts', () => {
  it('has a text and known keywords for every factor', () => {
    const keys = POINTS.flatMap((a, i) => [...SIGN_TEXT.map((_, k) => `sign:${a}:${k}`), ...HOUSE_TEXT.map((_, k) => `house:${a}:${k + 1}`), ...POINTS.filter((_, j) => j !== i).flatMap((b) => ['N', 'H', 'D'].flatMap((t) => [`aspect:${a}:${b}:${t}`, `transit:${a}:${b}:${t}`]))]);
    for (const k of keys) { const e = standard(k); expect(validKey(k)).toBe(true); expect(e.body.length, k).toBeGreaterThan(20); expect(e.title + e.body + e.words.join(), k).not.toMatch(/undefined|  /); if (!k.startsWith('sign')) expect(e.words.length, k).toBeGreaterThan(0); }
    for (const a of POINTS) for (const b of POINTS) if (a !== b) for (const t of ['N', 'H', 'D'] as const) for (const w of pairWords(a, b, t)) expect(WORDS[w], `${a} ${b} ${w}`).toBeDefined();
    for (const t of [...SIGN_TEXT, ...HOUSE_TEXT]) for (const w of t[1].split(' ')) expect(WORDS[w], w).toBeDefined();
  });
  it('refuses unknown keys', () => { for (const k of ['sign:sun:12', 'house:sun:0', 'aspect:sun:moon:X', 'x:sun:1', 'sign:sun:1:2', 'sign:lilith:1', '']) expect(validKey(k), k).toBe(false); });
  it('finds the factors of a chart', () => {
    expect(fs.filter((f) => f.kind === 'sign')).toHaveLength(14); expect(fs.filter((f) => f.kind === 'house')).toHaveLength(12);
    expect(fs.find((f) => f.key.startsWith('sign:sun'))!.sign).toBe(10); expect(fs.filter((f) => f.kind === 'aspect')).toHaveLength(c.aspects.length);
    expect(transitFactors([{ a: 'saturn', b: 'sun', type: 'square', angle: 90, orb: 1, applying: true }])[0].key).toBe('transit:saturn:sun:D');
  });
});
describe('synthesis', () => {
  it('rates a word by its exact probability', () => {
    const f = natalFactors(c.points.filter((p) => p.key === 'sun' || p.key === 'mars').map((p) => ({ ...p, lon: 5 })), null, [], all), r = rate(f, []).find((x) => x.word === 'courage')!;
    expect(r.factors).toHaveLength(2); expect(r.expected).toBeCloseTo(2 / 12); expect(r.score).toBeCloseTo(-10 * Math.log10(1 / 144));
  });
  it('groups by family, strongest first', () => {
    const e = rate(fs, []);
    const t = tree(e, 10, true); expect(t.length).toBeGreaterThan(3); expect(new Set(t.map((x) => x.family)).size).toBe(t.length); t.forEach((x, i) => { if (i) expect(x.score).toBeLessThanOrEqual(t[i - 1].score); x.near.forEach((n) => expect(n.family).toBe(x.family)); });
    expect(tree(e, 10, false).every((x) => !x.near.length)).toBe(true);
  });
  it('counts every factor among its own rivals, so no word is rated impossible', () => {
    const t = transitFactors(c.points.flatMap((p) => c.points.map((q) => ({ a: p.key, b: q.key, type: 'trine' as const, angle: 120, orb: 0, applying: true })))).slice(0, 20);
    for (const f of [...fs, ...t]) for (const r of rate([f], [{ key: f.key, body: 'x', words: ['mine'] }])) { expect(r.expected, f.key).toBeGreaterThan(0); expect(r.score).toBeLessThan(40); }
  });
  it('uses own phrases', () => {
    const own = [{ key: fs[0].key, body: 'Mine', words: ['gardening'] }]; expect(entry(fs[0].key, own)).toMatchObject({ body: 'Mine', own: true });
    expect(rate(fs, own).find((x) => x.word === 'gardening')!.factors).toEqual([fs[0]]);
  });
});
