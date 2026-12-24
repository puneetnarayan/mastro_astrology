import * as A from 'astronomy-engine';
import sweph from 'sweph';
import { describe, expect, it } from 'vitest';
import { computeChart, equatorial, frameAt, instant, obliquity, sun } from '@/lib/astro/engine';
import { YEAR, directedArc, forecast, returnReport, solarAge, solarReturn, transitJd } from '@/lib/astro/forecast';
import { jdFromLocal, localOf, step, toBirth } from '@/lib/astro/moment';
import { circle, directArc, mundane, primaryDirections, type PdOptions } from '@/lib/astro/primary';
import { search, type Query } from '@/lib/astro/search';
import { DEFAULT_SETTINGS, METHOD_KEYS, NAIBOD, arc, isDated, norm360, type Moment, type Ring, type Settings } from '@/lib/astro/types';
import { birth } from './helpers';

const S = DEFAULT_SETTINGS, natal = birth({ year: 1985, month: 2, day: 11, hour: 6, minute: 30, tz: 'Asia/Kolkata', lat: 28.65, lon: 77.23 });
const jd0 = instant(natal).jdUt, delhi = { place: 'Delhi', tz: 'Asia/Kolkata', lat: 28.65, lon: 77.23 };
const at = (jd: number): Moment => ({ ...delhi, jd });
const fc = (o: Partial<Settings['forecast']>): Settings => ({ ...S, forecast: { ...S.forecast, ...o } });
const ring = (r: Ring, jd: number, s = S) => forecast(natal, null, [r], at(jd), s).rings[0];
const lon = (r: { points: { key: string; lon: number }[] }, k: string) => r.points.find((p) => p.key === k)!.lon;
const near = (a: number, b: number, tol = 1e-4) => expect(Math.abs(arc(a, b))).toBeLessThan(tol);
const jdOf = (d: Date) => d.getTime() / 86400000 + 2440587.5;
const minutes = (a: number, b: number) => Math.abs(a - b) * 1440;

describe('directions and progressions', () => {
  it("symbolic directions reproduce the guide's example at age 72.6", () => {
    const jd = solarReturn(jd0, 72) + 0.6 * YEAR;
    expect(directedArc('SD', jd0, jd, S)).toBe(72);
    expect(directedArc('SD', jd0, jd, fc({ sdStep: 59 / 60 + 8.33 / 3600 }))).toBeCloseTo(70 + 58 / 60, 1);
    expect(directedArc('SD', jd0, jd, fc({ sdContinuous: true }))).toBeCloseTo(72.6, 2);
    expect(directedArc('SD', jd0, jd, fc({ sdConverse: true }))).toBe(-72);
  });
  it('secondary progressions show the sky one day per year after birth', () => {
    const r = ring({ method: 'SP' }, jd0 + 30 * YEAR), later = computeChart(toBirth(at(jd0 + 30)), S);
    for (const p of later.points) if (p.key !== 'asc' && p.key !== 'mc') near(lon(r, p.key), p.lon);
    near(lon(r, 'mc'), norm360(lon(computeChart(natal, S), 'mc') + sun(jd0 + 30).lon - sun(jd0).lon));
    const q = ring({ method: 'SP' }, jd0 + 30 * YEAR, fc({ spAngles: '361' }));
    near(lon(q, 'asc'), lon(later, 'asc'), 0.01);
    const n = ring({ method: 'SP' }, jd0 + 30 * YEAR, fc({ spAngles: 'naibod' }));
    near(lon(n, 'mc'), norm360(lon(computeChart(natal, S), 'mc') + 30 * NAIBOD));
    expect(ring({ method: 'SP' }, jd0 + 30 * YEAR, fc({ spBija: true })).jd! - jd0).toBeCloseTo(30 * 0.99727, 5);
    expect(ring({ method: 'SP' }, jd0 + 30 * YEAR, fc({ spConverse: true })).jd! - jd0).toBeCloseTo(-30, 6);
  });
  it('solar arc keeps natal distances and moves by the progressed Sun', () => {
    const r = ring({ method: 'SA' }, jd0 + 40 * YEAR), c = computeChart(natal, S), a = norm360(sun(jd0 + 40).lon - sun(jd0).lon);
    for (const p of c.points) near(lon(r, p.key), norm360(p.lon + a));
    expect(ring({ method: 'SA' }, jd0 + 40 * YEAR, fc({ saConverse: true })).arc!).toBeLessThan(-38);
  });
  it('profections move 30 degrees from one solar return to the next', () => {
    expect(directedArc('PF', jd0, solarReturn(jd0, 41), S)).toBeCloseTo(1230, 4);
    expect(solarAge(jd0, solarReturn(jd0, 5) - 0.01).n).toBe(4);
    expect(solarAge(jd0, jd0 - 10).n).toBe(-1);
  });
  it('tertiary progressions: type 1 moves in whole months, type 2 continuously', () => {
    const jd = jd0 + 10.5 * 27.321661;
    expect(ring({ method: 'TP' }, jd, fc({ tpType: 1 })).jd! - jd0).toBeCloseTo(10, 6);
    expect(ring({ method: 'TP' }, jd).jd! - jd0).toBeCloseTo(10.5, 6);
  });
  it('a synastry or transit wheel equals the chart of that moment, and converse transits mirror the date', () => {
    const other = birth({ year: 1990, month: 6, day: 1, tz: 'Europe/Paris', lat: 48.85, lon: 2.35 }), c = computeChart(other, S);
    const y = ring({ method: 'SY', name: 'X', birth: other }, jd0);
    for (const p of c.points) near(lon(y, p.key), p.lon);
    expect(transitJd(jd0, jd0 + 100, fc({ trConverse: true }))).toBeCloseTo(jd0 - 100, 8);
  });
  it('relocation keeps the planets and moves the angles', () => {
    const ny = { place: 'New York', tz: 'America/New_York', lat: 40.71, lon: -74 }, a = forecast(natal, null, [], at(jd0), S).natal, b = forecast(natal, ny, [], at(jd0), S).natal;
    near(lon(a, 'sun'), lon(b, 'sun'));
    near(b.asc!, frameAt(jd0, 40.71, -74, S).asc);
    expect(Math.abs(arc(a.asc!, b.asc!))).toBeGreaterThan(30);
  });
  it('every method works in both zodiacs, and applying aspects tighten', () => {
    for (const zodiac of ['tropical', 'sidereal'] as const) for (const method of METHOD_KEYS) if (isDated(method)) {
      const s: Settings = { ...fc({ sdContinuous: true }), zodiac }, jd = jd0 + 33.3 * YEAR, dt = method === 'TR' ? 0.01 : 1, r = ring({ method }, jd, s), l = ring({ method }, jd + dt, s), n = computeChart(natal, s);
      expect(r.toNatal.length, method).toBeGreaterThan(0);
      for (const a of r.toNatal) if (a.applying !== null && a.orb > 0.02) expect(Math.abs(Math.abs(arc(lon(n, a.b), lon(l, a.a))) - Math.round((a.angle - a.orb) * 1e6) / 1e6) < 1000 && (Math.abs(arc(lon(n, a.b), lon(l, a.a))) - a.angle) * (a.angle > target(a.type) ? 1 : -1) < 0, `${method} ${a.a} ${a.type} ${a.b}`).toBe(a.applying);
    }
  });
});
const ANG: Record<string, number> = { conjunction: 0, semisquare: 45, sextile: 60, square: 90, trine: 120, sesquiquadrate: 135, quincunx: 150, opposition: 180 };
const target = (t: string) => ANG[t];

describe('solar returns', () => {
  it('bring the Sun back to its natal place', () => {
    for (const n of [1, 41, 80]) near(sun(solarReturn(jd0, n)).lon, sun(jd0).lon, 1e-6);
    sweph.set_sid_mode(0, 0, 0);
    const sid = (jd: number) => sweph.calc_ut(jd, 0, 2 | 65536).data[0];
    near(sid(solarReturn(jd0, 40, true)), sid(jd0), 0.0005);
  });
  it('annual directions: MC arc near 445 degrees, last contact before the next return', () => {
    const r = returnReport(natal, null, 2026, false, delhi, 'mc', S);
    expect(r.total).toBeGreaterThan(435); expect(r.total).toBeLessThan(455);
    expect(r.age).toBe(41);
    near(r.profection!.lon, norm360(computeChart(natal, S).asc! + 30 * 41));
    expect(r.hits.every((h) => h.jd >= r.jd && h.jd <= r.next)).toBe(true);
  });
});

describe('date search agrees with astronomy-engine', () => {
  const from = at(jdOf(new Date(Date.UTC(2026, 11, 24)))), go = (q: Query, dir: 1 | -1 = 1, w = from) => search(q, dir, natal, null, w, S);
  it('lunar phases', () => {
    for (const [p, dir] of [[0, 1], [180, 1], [90, -1]] as const) {
      const ref = A.SearchMoonPhase(p, dir > 0 ? new Date(Date.UTC(2026, 11, 24)) : new Date(Date.UTC(2026, 11, 24)), dir * 32)!;
      expect(minutes(go({ kind: 'phase', phases: [p] }, dir).jd, jdOf(ref.date))).toBeLessThan(2);
    }
  });
  it('ingress of the Sun at the equinox', () => {
    expect(minutes(go({ kind: 'sign', method: 'TR', key: 'sun' }, 1, at(jdOf(new Date(Date.UTC(2027, 2, 5))))).jd, jdOf(A.Seasons(2027).mar_equinox.date))).toBeLessThan(2);
  });
  it('sunrise position: Sun on the Ascendant is within the time refraction explains', () => {
    const r = go({ kind: 'angle', key: 'sun', angle: 'asc' }).jd, ref = A.SearchRiseSet(A.Body.Sun, new A.Observer(28.65, 77.23, 0), 1, new Date(Date.UTC(2026, 11, 24)), 2)!;
    expect(minutes(r, jdOf(ref.date))).toBeLessThan(8);
  });
  it('finds each pass of a retrograde transit, in both directions', () => {
    const q: Query = { kind: 'degree', method: 'TR', key: 'mercury', lon: 0 }, hits: number[] = [];
    // Mercury station: take a degree crossed three times.
    const st = go({ kind: 'station', key: 'mercury' }).jd, c = computeChart(toBirth(at(st - 3)), S);
    const deg: Query = { ...q, lon: lon(c, 'mercury') };
    let w = at(st - 30);
    for (let i = 0; i < 3; i++) { const h = go(deg, 1, w); hits.push(h.jd); w = at(h.jd); }
    expect(hits[2] - hits[0]).toBeLessThan(60);
    for (const h of hits) near(lon(computeChart(toBirth(at(h)), S), 'mercury'), deg.lon, 0.001);
    expect(go(deg, -1, at(hits[2])).jd).toBeCloseTo(hits[1], 4);
  });
  it('works for symbolic wheels and explains when it cannot', () => {
    for (const method of ['SP', 'SA', 'TP', 'PF'] as const) {
      const goal = norm360(lon(ring({ method }, from.jd), 'moon') + 20), h = go({ kind: 'degree', method, key: 'moon', lon: goal });
      near(lon(ring({ method }, h.jd), 'moon'), goal, 0.001);
      expect(h.jd).toBeGreaterThan(from.jd);
    }
    expect(() => go({ kind: 'sign', method: 'SD', key: 'sun' })).toThrow(/steps/);
    expect(() => go({ kind: 'sign', method: 'SA', key: 'sun' }, -1, at(jd0 + 1))).toThrow(/130 years/);
  });
});

describe('primary directions', () => {
  const f = frameAt(jd0, 28.65, 77.23, S), eps = obliquity(jd0), pt = (l: number) => equatorial(norm360(l), 0, eps);
  it('mundane positions match the cusps of Placidus and Regiomontanus houses', () => {
    for (const [hs, fn] of [['P', mundane], ['R', circle]] as const) {
      const c = frameAt(jd0, 28.65, 77.23, { ...S, houseSystem: hs }).cusps;
      for (const [h, m] of [[10, 0], [11, 30], [12, 60], [1, 90], [2, 120], [3, 150], [7, -90]]) expect(Math.abs(arc(fn(pt(c[h - 1]), f.armc, 28.65)!, m)), `${hs}${h}`).toBeLessThan(0.001);
    }
  });
  it('turning the sky by the arc brings the point to the angle, in every method', () => {
    for (const method of ['semiarc', 'pole', 'regio'] as const) for (const l of [10, 95, 200, 333]) for (const [key, sig] of [['asc', f.asc], ['mc', f.mc]] as const) {
      const d = directArc(pt(l), pt(sig), f.armc, 28.65, method)!;
      const h = sweph.houses_armc(norm360(f.armc + d), 28.65, eps, 'P').data.points;
      near(key === 'asc' ? h[0] : h[1], l, 0.001);
    }
  });
  it('semi-arc and under-the-pole directions between planets stay close to each other', () => {
    for (const [a, b] of [[40, 70], [200, 230], [300, 20]]) near(directArc(pt(b), pt(a), f.armc, 28.65, 'semiarc')!, directArc(pt(b), pt(a), f.armc, 28.65, 'pole')!, 2);
  });
  it('lists directions within the age limit, and converse arcs complete the circle', () => {
    const o: PdOptions = { method: 'semiarc', plane: 'zodiaco', key: 'naibod', converse: false, significators: 'all', aspects: ['conjunction', 'square'], maxAge: 100 };
    const r = primaryDirections(natal, null, o, S);
    expect(r.length).toBeGreaterThan(20);
    expect(r.every((x) => x.age <= 100 && Math.abs(x.arc / x.age - NAIBOD) < 1e-9)).toBe(true);
    for (const method of ['semiarc', 'regio'] as const) expect(primaryDirections(natal, null, { ...o, method, plane: 'mundo', converse: true }, S).length).toBeGreaterThan(5);
    expect(() => primaryDirections({ ...natal, timeKnown: false }, null, o, S)).toThrow(/birth time/);
  });
});

describe('time navigation', () => {
  it('keeps the clock time across daylight saving, and clamps month ends', () => {
    const ny = { place: '', tz: 'America/New_York', lat: 40.7, lon: -74 }, m = { ...ny, jd: jdFromLocal(ny, { year: 2026, month: 1, day: 31, hour: 9, minute: 30, second: 0 }) };
    expect(localOf(step(m, 'month', 1))).toMatchObject({ month: 2, day: 28, hour: 9, minute: 30 });
    expect(localOf(step(m, 'day', 60))).toMatchObject({ month: 4, day: 1, hour: 9 });
    expect(localOf(step(m, 'year', -2))).toMatchObject({ year: 2024, month: 1, day: 31 });
    const old = { ...m, jd: 2300000.25 };
    expect(step(step(old, 'day', 5), 'day', -5).jd).toBeCloseTo(old.jd, 5);
  });
});
