import * as A from 'astronomy-engine';
import { describe, expect, it } from 'vitest';
import { THEMES, curves, factorsAt, peaks, relevance, type CurveRun } from '@/lib/astro/curves';
import { computeChart, instant } from '@/lib/astro/engine';
import { forecast } from '@/lib/astro/forecast';
import { pairId, parallels, resonances } from '@/lib/astro/resonance';
import { curveData, scan, sweep, timeline, transitTrack, type ScanOptions } from '@/lib/astro/scan';
import { search } from '@/lib/astro/search';
import { ASPECTS, DEFAULT_SETTINGS as S, arc, norm360, type Moment, type Point, type PointKey } from '@/lib/astro/types';
import { birth } from './helpers';

const b = birth({ year: 1985, month: 2, day: 11, hour: 6, minute: 30, tz: 'Asia/Kolkata', lat: 28.65, lon: 77.23 }), chart = computeChart(b, S), jd0 = instant(b).jdUt;
const jdOf = (y: number, m = 1, d = 1) => Date.UTC(y, m - 1, d) / 86400000 + 2440587.5, at = (jd: number): Moment => ({ place: '', tz: 'UTC', lat: 28.65, lon: 77.23, jd });
const O: ScanOptions = { methods: ['TR'], points: ['mercury', 'mars', 'saturn', 'pluto'], angles: true, natal: ['sun', 'moon', 'asc'], aspects: ['conjunction', 'square', 'trine', 'opposition'], signs: true, houses: true, stations: true, months: 24 };
const pt = (key: PointKey, lon: number, dec = 0): Point => ({ key, lon, lat: 0, ra: 0, dec, dist: 1, speed: 1, house: null });
const lonOf = (k: PointKey) => chart.points.find((p) => p.key === k)!.lon;

describe('aspect scan', () => {
  const r = scan(b, null, at(jdOf(2026)), O, S);
  it('finds the same transits as a dense independent sampling', () => {
    // Positions from astronomy-engine every 6 hours, refraction and aberration aside: count sign changes for Mars and Saturn.
    for (const [key, body] of [['mars', A.Body.Mars], ['saturn', A.Body.Saturn]] as const) {
      const f = (jd: number) => A.Ecliptic(A.GeoVector(body, new Date((jd - 2440587.5) * 86400000), true)).elon, found: { jd: number; id: string }[] = [];
      const goals = O.natal.flatMap((n) => O.aspects.flatMap((a) => [...new Set([norm360(lonOf(n) + ASPECTS[a].angle), norm360(lonOf(n) - ASPECTS[a].angle)])].map((lon) => ({ lon, id: `${a} ${n}` }))));
      for (let t = jdOf(2026), v = f(t); t < jdOf(2028); t += 0.25) { const w = f(t + 0.25); for (const g of goals) { const x = arc(g.lon, v), y = arc(g.lon, w); if (x * y < 0 && Math.abs(x) < 90) found.push({ jd: t + 0.125, id: g.id }); } v = w; }
      const mine = r.rows.filter((x) => x.key === key && x.kind === 'aspect');
      expect(mine.length).toBe(found.length); if (key === 'mars') expect(mine.length).toBeGreaterThan(3);
      found.forEach((x) => expect(mine.some((m) => `${m.aspect} ${m.natal}` === x.id && Math.abs(m.jd - x.jd) < 0.5)).toBe(true));
    }
  });
  it('puts every row exactly on its target, in order', () => {
    r.rows.forEach((x, i) => {
      if (i) expect(x.jd).toBeGreaterThanOrEqual(r.rows[i - 1].jd);
      const p = forecast(b, null, [{ method: 'TR' }], at(x.jd), S).rings[0].points.find((q) => q.key === x.key)!;
      if (x.kind === 'aspect') expect(Math.abs(arc(p.lon, lonOf(x.natal!)))).toBeCloseTo(ASPECTS[x.aspect!].angle, 4);
      if (x.kind === 'station') expect(Math.abs(p.speed)).toBeLessThan(1e-3);
    });
  });
  it('names the sign and house entered, also in retrograde motion', () => {
    const inside = r.rows.filter((x) => x.kind === 'sign' || x.kind === 'house'); expect(inside.some((x) => x.retro)).toBe(true);
    for (const x of inside) { const p = forecast(b, null, [{ method: 'TR' }], at(x.jd + 0.05), S).rings[0].points.find((q) => q.key === x.key)!; expect(x.kind === 'sign' ? Math.floor(p.lon / 30) : p.natalHouse).toBe(x.into); }
  });
  it('agrees with the date search for symbolic methods', () => {
    for (const m of ['SP', 'SA', 'TP', 'PF'] as const) {
      const rows = scan(b, null, at(jdOf(2010)), { ...O, methods: [m], points: ['sun', 'moon'], natal: chart.points.map((p) => p.key), months: 240, signs: false, houses: false, stations: false }, S).rows, first = rows[0];
      expect(rows.length).toBeGreaterThan(0);
      expect(search({ kind: 'aspect', method: m, key: first.key, aspect: first.aspect!, natal: first.natal! }, 1, b, null, at(jdOf(2010)), S).jd).toBeCloseTo(first.jd, 3);
    }
  });
  it('explains what was left out', () => { expect(scan(b, null, at(jdOf(2026)), { ...O, methods: ['SD'] }, S).notes[0]).toMatch(/SD was left out/); expect(scan(b, null, at(jd0 - 5000), { ...O, methods: ['SP'], months: 12 }, S).notes[0]).toMatch(/before birth/); });
  it('keeps two hits on each side of a turning point', () => { const f = (t: number) => 10 - (t - 5.2) ** 2 * 0.1; expect(sweep(f, [9.99], 0, 10, 2).hits).toHaveLength(2); expect(sweep(f, [9.99], 0, 10, 2).turns[0].jd).toBeCloseTo(5.2, 5); });
});

describe('timeline of a transit', () => {
  it('covers all passes of a retrograde loop, with entries and exits on the orb', () => {
    const row = scan(b, null, at(jdOf(2026)), { ...O, points: ['saturn', 'pluto', 'neptune'], signs: false, houses: false, stations: false, months: 60 }, S).rows;
    const triple = row.find((x) => row.filter((y) => y.key === x.key && y.natal === x.natal && y.aspect === x.aspect && Math.abs(y.jd - x.jd) < 500).length === 3)!;
    expect(triple).toBeDefined();
    const t = timeline(b, null, at(triple.jd), triple.key as 'saturn', triple.aspect!, triple.natal!, 2, S), n = (k: string) => t.events.filter((e) => e.kind === k).length;
    expect(n('exact')).toBe(scan(b, null, at(t.events[0].jd), { ...O, points: [triple.key as 'saturn'], natal: [triple.natal!], aspects: [triple.aspect!], signs: false, houses: false, stations: false, months: 120 }, S).rows.filter((x) => x.jd < t.events.at(-1)!.jd).length); expect(n('exact')).toBeGreaterThanOrEqual(3); expect(n('entry')).toBe(n('exit')); expect(t.events[0].kind).toBe('entry'); expect(t.events.at(-1)!.kind).toBe('exit'); expect(n('retro')).toBeGreaterThan(0);
    for (const e of t.events) expect(Math.abs(e.off)).toBeCloseTo(e.kind === 'exact' ? 0 : e.kind === 'entry' || e.kind === 'exit' ? 2 : Math.abs(e.off), 4);
    expect(timeline(b, null, at(triple.jd + 40), triple.key as 'saturn', triple.aspect!, triple.natal!, 2, S).events).toHaveLength(t.events.length);
  });
  it('finds the nearest passage when the aspect is not in orb, and works for fast bodies', () => { const t = timeline(b, null, at(jdOf(2026)), 'moon', 'trine', 'sun', 2, S); expect(t.events.map((e) => e.kind)).toEqual(['entry', 'exact', 'exit']); expect(Math.abs(t.events[1].jd - jdOf(2026))).toBeLessThan(15); });
});

describe('resonances', () => {
  const kind = (n: Point[], r: Point[], m: 'TR' | 'SP' | 'SA', o = {}) => resonances(n, r, m, { ...S, resonance: { ...S.resonance, ...o } }).get(pairId(n[0].key, n[1].key))?.kind;
  it('follows the examples in the guide', () => {
    const sq = [pt('mercury', 0), pt('uranus', 90)];
    expect(kind(sq, [pt('mercury', 50), pt('uranus', 230)], 'TR')).toBe('resonance');
    expect(kind(sq, [pt('mercury', 50), pt('uranus', 170)], 'TR')).toBe('resonance');
    expect(kind(sq, [pt('mercury', 50), pt('uranus', 170)], 'TR', { rule: 'group' })).toBeUndefined();
    expect(kind(sq, [pt('mercury', 50), pt('uranus', 230)], 'TR', { rule: 'group' })).toBe('resonance');
    // Mars-Jupiter 92 and 90 degrees; mirror repetition 170 and 169.
    expect(kind([pt('mars', 0), pt('jupiter', 92)], [pt('mars', 10), pt('jupiter', 100)], 'TR')).toBe('repetition');
    expect(kind([pt('mars', 0), pt('jupiter', 170)], [pt('mars', 12), pt('jupiter', 203)], 'SP')).toBe('repetition');
    // 3 degrees x 0.75 = 2.25 for Sun-Saturn.
    expect(kind([pt('sun', 0), pt('saturn', 20)], [pt('sun', 50), pt('saturn', 72.2)], 'TR')).toBe('repetition'); expect(kind([pt('sun', 0), pt('saturn', 20)], [pt('sun', 50), pt('saturn', 72.3)], 'TR')).toBeUndefined();
  });
  it('treats slow pairs in progressions as motionless and ignores directed wheels', () => {
    expect(kind([pt('jupiter', 0), pt('saturn', 90)], [pt('jupiter', 5), pt('saturn', 93)], 'SP')).toBe('still'); expect(kind([pt('sun', 0), pt('saturn', 90)], [pt('sun', 40), pt('saturn', 130)], 'SP')).toBe('repetition');
    expect(kind([pt('sun', 0), pt('mc', 90)], [pt('sun', 40), pt('mc', 130)], 'SP')).toBe('still'); expect(kind([pt('sun', 0), pt('saturn', 90)], [pt('sun', 40), pt('saturn', 130)], 'SA')).toBeUndefined();
  });
  it('parallels', () => { expect(parallels([pt('sun', 0, 10), pt('moon', 0, -10.5), pt('mars', 0, 3)], [], 1, true)).toHaveLength(0); const l = [pt('sun', 0, 10), pt('moon', 0, -10.5), pt('mars', 0, 3)]; expect(parallels(l, l, 1, true)).toEqual([{ a: 'sun', b: 'moon', contra: true, orb: 0.5 }]); });
});

describe('forecast curves', () => {
  const run: CurveRun = { birth: b, relocate: null, settings: S, from: at(jdOf(2026)), unit: 'day', every: 1, count: 366, aspectOrb: 1.32, midpointOrb: 0.35, moon: false };
  const d = curveData(run), c = curves(d.track, d.natal.points, run);
  it('gives a score for every theme and date, equal to the sum of its factors', () => {
    expect(c).toHaveLength(THEMES.length); expect(c.every((x) => x.score.length === 366 && x.mood.every((m) => m >= -1 && m <= 1))).toBe(true);
    const f = factorsAt(d.track, 100, d.natal.points, run); expect(c[2].score[100]).toBeCloseTo(100 * f.reduce((t, x) => t + x.strength * relevance(x, THEMES[2].w), 0), 1);
  });
  it('scores 100 for one exact slow conjunction between leading points', () => { const t = { keys: ['uranus' as const], jd: [0], lon: [[50]] }; expect(curves(t, [pt('uranus', 50)], { aspectOrb: 1.32, midpointOrb: 0 }).find((x) => x.id === 'change')!.score[0]).toBe(100); });
  it('ranks separate peaks', () => { const p = peaks({ score: [1, 5, 5, 2, 9, 1, 1, 1, 1, 1, 7, 3], mood: Array(12).fill(0) }, Array.from({ length: 12 }, (_, i) => i), 5); expect(p.map((x) => x.score)).toEqual([9, 7]); for (const x of c) { const q = peaks(x, d.track.jd, 5); q.forEach((a, i) => q.slice(i + 1).forEach((z) => { expect(a.score).toBeGreaterThanOrEqual(z.score); expect(Math.abs(a.jd - z.jd)).toBeGreaterThanOrEqual(5 - 1e-6); })); } });
  it('track rows match the transit wheel', () => { const t = transitTrack(at(jdOf(2027)), 'month', 2, 3, ['mars', 'node'], S), w = forecast(b, null, [{ method: 'TR' }], at(t.jd[2]), S).rings[0].points; expect(t.lon[2][0]).toBeCloseTo(w.find((p) => p.key === 'mars')!.lon, 4); expect(t.jd[2]).toBeCloseTo(jdOf(2027, 5), 6); });
});
