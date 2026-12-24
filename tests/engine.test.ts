import * as A from 'astronomy-engine';
import { describe, expect, it } from 'vitest';
import { computeChart, houseOf } from '@/lib/astro/engine';
import { ASPECTS, ASPECT_KEYS, DEFAULT_SETTINGS, HOUSE_SYSTEMS, arc, norm360, type HouseSystem, type PointKey, type Settings } from '@/lib/astro/types';
import { birth } from './helpers';

const all: Settings = {
  ...DEFAULT_SETTINGS, vertex: true,
  bodies: ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'node', 'southNode', 'lilith', 'chiron', 'pholus', 'ceres', 'pallas', 'juno', 'vesta'],
};
const sym: Record<string, PointKey> = { '☉': 'sun', '☽': 'moon', '☿': 'mercury', '♀': 'venus', '♂': 'mars', '♃': 'jupiter', '♄': 'saturn', '♅': 'uranus', '♆': 'neptune', '♇': 'pluto', '☊': 'node', A: 'asc', M: 'mc' };

/** Orbs printed by Mastro 8.0.2 in its bundled example charts, to 0.01 degree. They use the mean lunar node. */
const MASTRO = [
  { name: 'Tenzin Gyatso', birth: birth({ year: 1935, month: 7, day: 6, hour: 4, minute: 38, timeMode: 'lmt', lat: 36 + 32 / 60, lon: 101 + 12 / 60 }),
    orbs: '☉60☽=3.18 ☉45♀=0.32 ☉90♂=5.35 ☉120♃=0.55 ☉120♄=2.87 ☉60♆=0.65 ☉0A=2.95 ☽60♃=3.72 ☽180♄=0.30 ☽120♅=4.78 ☽0♆=2.53 ☽45♇=0.51 ☽135☊=2.34 ☽60A=0.23 ☿60♀=2.72 ☿90M=3.73 ♀120♅=6.73 ♂90♇=6.99 ♂90☊=4.14 ♃120♄=3.42 ♃180♅=8.50 ♃60♆=1.19 ♃120A=3.49 ♄180♆=2.22 ♄135♇=0.21 ♄120A=0.08 ♅45M=1.82 ♆45♇=2.02 ♆60A=2.30 ♇180☊=2.86 ♇120M=3.47' },
  { name: 'Ingrid Betancourt', birth: birth({ year: 1961, month: 12, day: 25, hour: 14, minute: 15, timeMode: 'manual', offsetMinutes: -300, lat: 4 + 36 / 60, lon: -(74 + 5 / 60) }),
    orbs: '☉135☽=2.26 ☉0☿=5.42 ☉0♀=7.80 ☉0♂=2.98 ☉120♅=3.40 ☉120♇=6.31 ☉135☊=1.57 ☽135♂=0.72 ☽180♃=7.41 ☽90♆=3.71 ☽0☊=3.83 ☽90A=4.06 ☿0♂=8.39 ☿60♆=3.61 ☿120♇=0.90 ☿120A=3.26 ♀0♂=4.83 ♀45♃=1.87 ♀120♅=4.40 ♀45♆=1.83 ♀120☊=5.63 ♀135A=1.48 ♂120♅=0.43 ♃90♆=3.70 ♃90A=3.35 ♃0M=2.76 ♄0M=7.36 ♅0♇=9.71 ♆60♇=2.72 ♆180A=0.35 ♆90M=6.46 ♇120A=2.37' },
  { name: 'Céline Dion', birth: birth({ year: 1968, month: 3, day: 30, hour: 12, minute: 15, timeMode: 'manual', offsetMinutes: -300, lat: 45 + 43 / 60, lon: -(73 + 29 / 60) }),
    orbs: '☉135♃=1.53 ☉0♄=4.62 ☉135♆=1.19 ☉0M=4.51 ☽0♂=2.34 ☽120♃=3.08 ☽90A=2.88 ☿0♀=0.66 ☿45♂=1.01 ☿180♅=8.60 ☿180♇=3.03 ☿135A=0.47 ♀45♂=1.67 ♀180♅=7.94 ♀180♇=2.37 ♀135A=1.13 ♂120♃=5.42 ♂90A=0.54 ♃90♆=0.34 ♄0☊=4.56 ♄0M=0.11 ♅60♆=0.37 ♅0♇=5.57 ♆120A=6.30' },
];

describe('agreement with Mastro 8.0.2', () => {
  for (const c of MASTRO) it(c.name, () => {
    const lon = Object.fromEntries(computeChart(c.birth, { ...all, trueNode: false }).points.map((p) => [p.key, p.lon]));
    const off = c.orbs.split(' ').map((o) => {
      const [, a, ang, b, orb] = /^(.)(\d+)(.)=([\d.]+)$/u.exec(o)!;
      const mine = Math.abs(Math.abs(arc(lon[sym[a]], lon[sym[b]])) - Number(ang));
      return { o, mine: +mine.toFixed(3), diff: Math.abs(mine - Number(orb)) };
    });
    expect(off.filter((x) => x.diff > 0.011)).toEqual([]);
  });
});

describe('agreement with an independent ephemeris (astronomy-engine)', () => {
  const bodies = { sun: A.Body.Sun, moon: A.Body.Moon, mercury: A.Body.Mercury, venus: A.Body.Venus, mars: A.Body.Mars, jupiter: A.Body.Jupiter, saturn: A.Body.Saturn, uranus: A.Body.Uranus, neptune: A.Body.Neptune, pluto: A.Body.Pluto } as const;
  for (const [y, m, d] of [[1850, 3, 9], [1947, 8, 15], [1985, 2, 11], [2026, 12, 24]]) it(`${y}`, () => {
    const r = computeChart(birth({ year: y, month: m, day: d, hour: 6 }), all);
    const time = A.MakeTime(new Date(Date.UTC(y, m - 1, d, 6)));
    for (const [k, body] of Object.entries(bodies)) {
      const ref = A.RotateVector(A.Rotation_EQJ_ECT(time), A.GeoVector(body, time, true)), lon = norm360((Math.atan2(ref.y, ref.x) * 180) / Math.PI);
      expect(Math.abs(arc(lon, r.points.find((p) => p.key === k)!.lon)), k).toBeLessThan(0.03);
    }
  });
});

describe('charts', () => {
  const delhi = birth({ year: 1985, month: 2, day: 11, hour: 6, minute: 30, tz: 'Asia/Kolkata', lat: 28.65, lon: 77.23 });
  it('every house system returns 12 cusps that place every point', () => {
    for (const hs of Object.keys(HOUSE_SYSTEMS) as HouseSystem[]) {
      const r = computeChart(delhi, { ...all, houseSystem: hs });
      expect(r.cusps, hs).toHaveLength(12);
      expect(r.cusps!.every(Number.isFinite), hs).toBe(true);
      for (const p of r.points) expect(p.house).toBeGreaterThan(0);
      expect(r.warnings, hs).toEqual([]);
    }
  });
  it('ascendant starts house 1 and MC house 10 in Placidus', () => {
    const r = computeChart(delhi, all);
    expect(r.points.find((p) => p.key === 'asc')!.house).toBe(1);
    expect(r.points.find((p) => p.key === 'mc')!.house).toBe(10);
  });
  it('sidereal positions differ from tropical by the ayanamsha and leave no state behind', () => {
    const t = computeChart(delhi, all), s = computeChart(delhi, { ...all, zodiac: 'sidereal' }), t2 = computeChart(delhi, all);
    expect(s.ayanamsha).toBeCloseTo(23.65, 1); // Lahiri, 1985
    for (const [i, p] of t.points.entries()) {
      expect(Math.abs(arc(s.points[i].lon, p.lon) - s.ayanamsha!), p.key).toBeLessThan(0.01);
      expect(s.points[i].dec).toBeCloseTo(p.dec, 3);
    }
    expect(t2).toEqual(t);
  });
  it('warns inside the polar circle, for unknown times and outside the data files', () => {
    expect(computeChart(birth({ lat: 78, lon: 15 }), all).warnings.join()).toMatch(/Porphyry/);
    const u = computeChart(birth({ timeKnown: false }), all);
    expect(u.cusps).toBeNull();
    expect(u.points.some((p) => p.key === 'asc')).toBe(false);
    expect(computeChart(birth({ year: 1200 }), DEFAULT_SETTINGS).warnings.join()).toMatch(/outside 1800-2399/);
  });
  it('houseOf handles the 0 Aries wrap', () => {
    const cusps = Array.from({ length: 12 }, (_, i) => norm360(345 + i * 30));
    expect(houseOf(350, cusps)).toBe(1);
    expect(houseOf(5, cusps)).toBe(1);
    expect(houseOf(15, cusps)).toBe(2);
  });
});

describe('aspects', () => {
  it('reduces orbs for slow points in planet mode', () => {
    const c = MASTRO[2].birth; // Uranus conjunct Pluto, 5.57 degrees
    const has = (s: Settings) => computeChart(c, s).aspects.some((a) => a.a === 'uranus' && a.b === 'pluto' && a.type === 'conjunction');
    expect(has({ ...all, orbMode: 'angle' })).toBe(true);
    expect(has({ ...all, orbMode: 'planet' })).toBe(false);
  });
  it('applying aspects get tighter an hour later', () => {
    const s = { ...all, orbs: Object.fromEntries(ASPECT_KEYS.map((k) => [k, { show: true, orb: 4 }])) as Settings['orbs'] };
    const now = computeChart(birth({}), s), later = computeChart(birth({ hour: 13 }), s);
    const lon = Object.fromEntries(later.points.map((p) => [p.key, p.lon]));
    for (const a of now.aspects) if (a.applying !== null && a.orb > 0.05) {
      const orb = Math.abs(Math.abs(arc(lon[a.a], lon[a.b])) - ASPECTS[a.type].angle);
      if (Math.abs(orb - a.orb) > 1e-6) expect(orb < a.orb, `${a.a} ${a.type} ${a.b}`).toBe(a.applying);
    }
  });
});
