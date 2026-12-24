import * as A from 'astronomy-engine';
import { describe, expect, it } from 'vitest';
import * as X from '@/lib/astro/analysis';
import { computeChart, instant } from '@/lib/astro/engine';
import * as K from '@/lib/astro/sky';
import { DEFAULT_SETTINGS as S, arc, norm360, type Moment, type Point, type PointKey } from '@/lib/astro/types';
import { birth } from './helpers';

const b = birth({ year: 1985, month: 2, day: 11, hour: 6, minute: 30, tz: 'Asia/Kolkata', lat: 28.65, lon: 77.23 }), chart = computeChart(b, S), jd0 = instant(b).jdUt;
const at = (jd: number): Moment => ({ place: '', tz: 'Asia/Kolkata', lat: 28.65, lon: 77.23, jd });
const jdOf = (d: Date) => d.getTime() / 86400000 + 2440587.5, J2027 = jdOf(new Date(Date.UTC(2027, 0, 1)));
const min = (a: number, c: number) => Math.abs(a - c) * 1440;
const pt = (key: PointKey, lon: number): Point => ({ key, lon, lat: 0, ra: 0, dec: 0, dist: 1, speed: 1, house: null });

describe('dignities', () => {
  it('Egyptian terms fill every sign and give each planet its traditional total of years', () => {
    const sum: Record<string, number> = {};
    for (const t of X.TERMS.egyptian) { let p = 0; for (const x of t) { sum[x.ruler] = (sum[x.ruler] ?? 0) + x.end - p; p = x.end; } expect(p).toBe(30); expect(new Set(t.map((x) => x.ruler)).size).toBe(5); }
    expect(sum).toEqual({ saturn: 57, jupiter: 79, mars: 66, venus: 82, mercury: 76 });
  });
  it('faces run in Chaldean order from Mars to Mars', () => {
    const f = Array.from({ length: 36 }, (_, i) => X.dignities(i * 10 + 5, true).face);
    expect(f.slice(0, 4)).toEqual(['mars', 'sun', 'venus', 'mercury']); expect(f[35]).toBe('mars');
  });
  it('known placements', () => {
    expect(X.dignities(19, true)).toMatchObject({ domicile: 'mars', exaltation: 'sun', triplicity: 'sun', term: 'mercury', face: 'sun' });
    expect(X.debility('sun', 195)).toBe('Fall'); expect(X.debility('mars', 40)).toBe('Detriment');
  });
  it('almuten scores add up', () => {
    const d = K.dayData(at(jd0), jd0 - 6.5 / 24, 5.5 / 24, S), r = X.almuten(chart.points, chart.cusps!, d.day, d.syzygy.lon, d.dayRuler, d.hourRuler);
    expect(r.rows).toHaveLength(5);
    expect(r.scores.reduce((t, x) => t + x.time, 0)).toBe(d.dayRuler ? 13 : 0);
  });
});

describe('midpoints, harmonics, patterns, derived houses', () => {
  it('uses the near midpoint across 0° Aries', () => { expect(X.midpoint(350, 20)).toBeCloseTo(5, 9); expect(X.midpoint(20, 350)).toBeCloseTo(5, 9); });
  it('finds direct and indirect midpoints', () => {
    const p = [pt('sun', 10), pt('moon', 50), pt('mars', 30.5), pt('venus', 75.2)], h = X.midpointHits(p, p, 45, 1).filter((x) => x.a === 'sun' && x.b === 'moon');
    expect(h.map((x) => [x.with, x.angle])).toEqual([['venus', 45], ['mars', 0]]);
  });
  it("matches the guide's harmonic example: 160° is H9, 4/9", () => { expect(X.simplestHarmonic(160)).toMatchObject({ n: 9, k: 4 }); expect(X.simplestHarmonic(90.4)).toMatchObject({ n: 4, k: 1 }); expect(X.simplestHarmonic(0.5)).toMatchObject({ n: 1 }); });
  it('recognises patterns once each', () => {
    const o = { major: 4, minor: 2, stellium: 8 }, names = (...l: number[]) => X.patterns(l.map((x, i) => pt(X.PLANETS10[i], x)), o).map((p) => p.name).sort();
    expect(names(0, 180, 90)).toEqual(['T-square']);
    expect(names(0, 120, 240)).toEqual(['Grand trine']);
    expect(names(0, 60, 210)).toEqual(['Yod']);
    expect(names(0, 180, 120, 240)).toEqual(['Grand trine', 'Kite']);
    expect(names(0, 90, 180, 270)).toEqual(['Grand cross', ...Array(4).fill('T-square')]);
    expect(names(0, 60, 180, 240)).toEqual(['Mystic rectangle']);
    expect(names(10, 13, 17)).toEqual(['Stellium']);
  });
  it('derived houses: with house 5 first, the Ascendant falls in house 9', () => {
    const d = X.deriveHouses(chart, 5);
    expect(d.cusps![0]).toBe(chart.cusps![4]);
    expect(d.points.find((p) => p.key === 'asc')!.house).toBe(9);
  });
});

describe('lots', () => {
  it('Fortune and Spirit change places by night and are symmetrical about the Ascendant', () => {
    const d = X.lots(chart.points, true), n = X.lots(chart.points, false), asc = chart.asc!;
    expect(d[0].lon).toBeCloseTo(n[1].lon, 9);
    expect(norm360(d[0].lon + d[1].lon)).toBeCloseTo(norm360(2 * asc), 6);
    expect(d).toHaveLength(12);
  });
});

describe('periods', () => {
  it('Vimshottari covers 120 years, with the first period partly elapsed', () => {
    const p = X.vimshottari(40, jd0);
    // 40° is the start of Rohini, ruled by the Moon.
    expect(p[0].lord).toBe('moon'); expect(p[0].start).toBeCloseTo(jd0, 4);
    expect((p[8].end - p[0].start) / 365.25).toBeCloseTo(120, 6);
    expect(p[0].sub.map((x) => x.lord).slice(0, 3)).toEqual(['moon', 'mars', 'node']);
    expect(p[0].sub[8].end).toBeCloseTo(p[0].end, 4);
    expect(X.nakshatra(359.9)).toMatchObject({ name: 'Revati', pada: 4, lord: 'mercury' });
  });
  it('Firdar cycles last 75 years in day and night order', () => {
    const d = X.firdar(0, true), n = X.firdar(0, false), m = X.firdar(0, false, true);
    expect(d[8].end / 365.2422).toBeCloseTo(75, 6);
    expect(d.slice(0, 3).map((x) => x.lord)).toEqual(['sun', 'venus', 'mercury']);
    expect(n.slice(0, 9).map((x) => x.lord)).toEqual(['moon', 'saturn', 'jupiter', 'mars', 'sun', 'venus', 'mercury', 'node', 'southNode']);
    expect(m.slice(3, 7).map((x) => x.lord)).toEqual(['mars', 'node', 'southNode', 'sun']);
  });
});

describe('sky data agrees with astronomy-engine', () => {
  it('lunations of 2027', () => {
    const l = K.lunations(J2027, J2027 + 365, S); expect(l.length).toBeGreaterThan(48);
    let q = A.SearchMoonQuarter(new Date(Date.UTC(2027, 0, 1)));
    for (const x of l) { expect(x.phase).toBe(q.quarter * 90); expect(min(x.jd, jdOf(q.time.date))).toBeLessThan(2); q = A.NextMoonQuarter(q); }
  });
  it('eclipses', () => {
    let s = A.SearchGlobalSolarEclipse(new Date(Date.UTC(2027, 0, 1)));
    for (const e of K.eclipses('solar', J2027, 6, false, S)) { expect(min(e.jd, jdOf(s.peak.date))).toBeLessThan(2); expect(e.type.toLowerCase()).toContain(s.kind); s = A.NextGlobalSolarEclipse(s.peak); }
    let l = A.SearchLunarEclipse(new Date(Date.UTC(2027, 0, 1)));
    for (const e of K.eclipses('lunar', J2027, 6, false, S)) { expect(min(e.jd, jdOf(l.peak.date))).toBeLessThan(2); expect(e.type.toLowerCase()).toBe(l.kind); l = A.NextLunarEclipse(l.peak); }
    expect(K.eclipses('solar', J2027, 1, true, S)[0].jd).toBeLessThan(J2027);
  });
  it('sunrise, sunset, sect, day ruler and Moon phase', () => {
    const noon = jdOf(new Date(Date.UTC(2026, 11, 24, 6, 30))), d = K.dayData(at(noon), noon - 0.5, 5.5 / 24, S), o = new A.Observer(28.65, 77.23, 0);
    expect(min(d.sunrise!, jdOf(A.SearchRiseSet(A.Body.Sun, o, 1, new Date(Date.UTC(2026, 11, 23, 20)), 1)!.date))).toBeLessThan(2);
    expect(min(d.sunset!, jdOf(A.SearchRiseSet(A.Body.Sun, o, -1, new Date(Date.UTC(2026, 11, 24)), 1)!.date))).toBeLessThan(2);
    expect(d.day).toBe(true); expect(d.dayRuler).toBe('jupiter'); expect(d.hours).toHaveLength(24);
    // 24 December 2026 is a Thursday; the first hour of the next day belongs to Venus.
    const next = K.dayData(at(noon + 1), noon + 0.5, 5.5 / 24, S); expect(next.dayRuler).toBe('venus');
    // Before sunrise the previous planetary day still runs.
    expect(K.dayData(at(noon - 0.4), noon - 0.5, 5.5 / 24, S).dayRuler).toBe('mercury');
    expect(d.lit).toBeCloseTo(A.Illumination(A.Body.Moon, new Date(Date.UTC(2026, 11, 24, 6, 30))).phase_fraction, 2);
    expect(d.syzygy.full || d.elongation < 180).toBe(true);
    for (const a of d.angles) for (const t of [a.asc, a.mc, a.dsc, a.ic]) expect(t).not.toBeNull();
  });
  it('polar night gives no sunrise and no planetary hours', () => { const d = K.dayData({ ...at(J2027), lat: 75 }, J2027, 0, S); expect(d.sunrise).toBeNull(); expect(d.hourRuler).toBeNull(); expect(d.day).toBe(false); });
  it('horizontal coordinates', () => {
    const t = new Date(Date.UTC(1985, 1, 11, 1)), eq = A.Equator(A.Body.Jupiter, t, new A.Observer(28.65, 77.23, 0), true, true), h = A.Horizon(t, new A.Observer(28.65, 77.23, 0), eq.ra, eq.dec), p = K.planes(at(jdOf(t)), computeChart({ ...b }, S).points).find((x) => x.key === 'jupiter')!;
    expect(Math.abs(arc(p.az, h.azimuth))).toBeLessThan(0.1); expect(Math.abs(p.alt - h.altitude)).toBeLessThan(0.1);
  });
  it('fixed stars: none missing from the catalogue, and J2000 places of well known stars', () => {
    expect(K.missingStars(2451545, S)).toBe(0);
    const l = K.stars(2451545, S), lon = (n: string) => l.find((x) => x.name === n)!.lon;
    // Regulus 29°50′ Leo, Spica 23°50′ Libra, Algol 26°10′ Taurus, Sirius 14°05′ Cancer
    for (const [n, x] of [['Regulus', 149.83], ['Spica', 203.84], ['Algol', 56.17], ['Sirius', 104.08]] as const) expect(Math.abs(arc(lon(n), x)), n).toBeLessThan(0.03);
  });
  it('nodes, Uranian planets and the ephemeris table', () => {
    const n = K.nodes(2451545, S);
    // Heliocentric ascending nodes at J2000: Mars 49.56°, Jupiter 100.46°
    expect(Math.abs(arc(n.find((x) => x.key === 'mars')!.helio[0], 49.56))).toBeLessThan(0.1); expect(Math.abs(arc(n.find((x) => x.key === 'jupiter')!.helio[0], 100.46))).toBeLessThan(0.1);
    expect(K.uranian(2451545, S)).toHaveLength(8);
    const g = K.ephemeris([jd0, jd0 + 1], false, S), h = K.ephemeris([J2027], true, S);
    expect(g[0].p[0]!.lon).toBeCloseTo(chart.points.find((p) => p.key === 'sun')!.lon, 4);
    const earth = A.Ecliptic(A.HelioVector(A.Body.Earth, new Date(Date.UTC(2027, 0, 1))));
    expect(Math.abs(arc(h[0].p[0]!.lon, earth.elon))).toBeLessThan(0.4);
  });
});
