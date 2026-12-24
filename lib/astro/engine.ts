import path from 'node:path';
import sweph from 'sweph';
import { findAspects } from './aspects';
import { civilDate, resolveTime } from './time';
import { BODIES, norm360, type Birth, type BodyKey, type ChartResult, type Point, type PointKey, type Settings } from './types';

const SWIEPH = 2, MOSEPH = 4, SPEED = 256, EQUATORIAL = 2048, SIDEREAL = 65536;
sweph.set_ephe_path(path.join(process.cwd(), 'ephe'));

function calc(jd: number, id: number, flags: number) {
  const r = sweph.calc_ut(jd, id, flags);
  if (r.flag < 0) return null;
  return { d: r.data, moshier: (r.flag & MOSEPH) !== 0 };
}

/** House containing a longitude, given twelve cusps. */
export function houseOf(lon: number, cusps: number[]): number {
  for (let i = 0; i < 12; i++) {
    const span = norm360(cusps[(i + 1) % 12] - cusps[i]);
    if (norm360(lon - cusps[i]) < span) return i + 1;
  }
  return 12;
}

export const tropical = (jd: number, id: number) => { const r = calc(jd, id, SWIEPH | SPEED); return r ? { lon: r.d[0], speed: r.d[3] } : null; };
export const sun = (jd: number) => tropical(jd, 0)!;
/** Sun measured from the fixed stars, whatever zodiac is chosen. Leaves the sidereal mode changed: call setZodiac before further sidereal work. */
export const siderealSun = (jd: number) => { sweph.set_sid_mode(0, 0, 0); const r = calc(jd, 0, SWIEPH | SPEED | SIDEREAL)!; return { lon: r.d[0], speed: r.d[3] }; };
export const obliquity = (jd: number) => sweph.calc_ut(jd, -1, 0).data[0];
export const bodyId = (key: BodyKey, s: Settings) => (key === 'node' || key === 'southNode' ? (s.trueNode ? 11 : 10) : key === 'lilith' ? (s.trueLilith ? 13 : 12) : BODIES[key].id);
export const setZodiac = (s: Settings) => { if (s.zodiac === 'sidereal') sweph.set_sid_mode(s.ayanamsha, 0, 0); };
export const ayan = (jd: number, s: Settings) => (s.zodiac === 'sidereal' ? ayanamsha(jd) : 0);
/** Right ascension and declination of an ecliptic position (tropical). */
export function equatorial(lon: number, lat: number, eps: number) { const r = sweph.cotrans([lon, lat, 1], -eps); return { ra: norm360(r[0]), dec: r[1] }; }

/** Tropical angles and cusps. */
export type Frame = { cusps: number[]; asc: number; mc: number; vertex: number; armc: number; failed: boolean };
const frame = (h: { flag: number; data: { houses: ArrayLike<number>; points: ArrayLike<number> } }): Frame =>
  ({ cusps: Array.from(h.data.houses).slice(0, 12), asc: h.data.points[0], mc: h.data.points[1], armc: h.data.points[2], vertex: h.data.points[3], failed: h.flag < 0 });
export const frameAt = (jd: number, lat: number, lon: number, s: Settings) => frame(sweph.houses_ex2(jd, 0, lat, lon, s.houseSystem));
/** Frame for a given tropical MC longitude, as used for progressed angles. */
export const frameFromMc = (mc: number, lat: number, eps: number, s: Settings) => frame(sweph.houses_armc(equatorial(mc, 0, eps).ra, lat, eps, s.houseSystem));

const HOUSE_FAIL = 'This house system cannot be calculated at this latitude. Porphyry houses are shown instead.';
export type Sky = { points: Point[]; cusps: number[] | null; asc: number | null; mc: number | null; warnings: string[] };

/** Positions at an instant, with houses from the given frame. Synchronous on purpose: Swiss Ephemeris keeps the sidereal mode in global state. */
export function positions(jd: number, f: Frame | null, s: Settings): Sky {
  setZodiac(s);
  const zod = s.zodiac === 'sidereal' ? SIDEREAL : 0, off = ayan(jd, s), warnings: string[] = [];
  const cusps = f && f.cusps.map((c) => norm360(c - off));
  if (f?.failed) warnings.push(HOUSE_FAIL);

  const points: Point[] = [];
  let moshier = false;
  const missing: string[] = [];
  for (const key of Object.keys(BODIES) as BodyKey[]) {
    if (!s.bodies.includes(key)) continue;
    const id = bodyId(key, s);
    const ecl = calc(jd, id, SWIEPH | SPEED | zod);
    const equ = calc(jd, id, SWIEPH | SPEED | EQUATORIAL);
    if (!ecl || !equ) { missing.push(BODIES[key].label); continue; }
    if (id < 10 && ecl.moshier) moshier = true;
    const opp = key === 'southNode';
    const lon = norm360(ecl.d[0] + (opp ? 180 : 0));
    points.push({
      key, lon, lat: opp ? -ecl.d[1] : ecl.d[1], ra: norm360(equ.d[0] + (opp ? 180 : 0)), dec: opp ? -equ.d[1] : equ.d[1],
      dist: id >= 10 && id <= 13 ? null : ecl.d[2], speed: ecl.d[3], house: cusps ? houseOf(lon, cusps) : null,
    });
  }
  if (moshier) warnings.push('This date is outside 1800-2399. A slightly less precise built-in ephemeris is used.');
  if (missing.length) warnings.push(`Not available for this date: ${missing.join(', ')}.`);

  if (f && cusps) {
    const eps = obliquity(jd);
    const add = (key: PointKey, trop: number) => {
      const lon = norm360(trop - off);
      points.push({ key, lon, lat: 0, ...equatorial(trop, 0, eps), dist: null, speed: 0, house: houseOf(lon, cusps) });
    };
    add('asc', f.asc);
    add('mc', f.mc);
    if (s.vertex) add('vertex', f.vertex);
  }
  return { points, cusps, asc: f && norm360(f.asc - off), mc: f && norm360(f.mc - off), warnings };
}

/** Instant of a chart from its data as entered. */
export const instant = (b: Birth) => resolveTime(b, (jd, lon) => {
  const r = sweph.lat_to_lmt(jd, lon);
  if (r.flag < 0) throw new Error(r.error);
  return r.data;
});

const p2 = (n: number) => String(n).padStart(2, '0');
export const utcText = (jd: number, cal: 'gregorian' | 'julian' = jd < 2299160.5 ? 'julian' : 'gregorian') => {
  const u = civilDate(jd, cal);
  return `${u.year}-${p2(u.month)}-${p2(u.day)} ${p2(u.hour)}:${p2(u.minute)}:${p2(u.second)}`;
};

/** `at` relocates the chart: same instant, houses and angles of another place. */
export function computeChart(b: Birth, s: Settings, at: { lat: number; lon: number } = b): ChartResult {
  const t = instant(b), jd = t.jdUt, warnings = [...t.warnings];
  if (!b.timeKnown) warnings.push('Birth time unknown: positions are for noon, and houses and angles are not shown. The Moon can be up to about 7° from the position shown.');
  const sky = positions(jd, b.timeKnown ? frameAt(jd, at.lat, at.lon, s) : null, s);
  return {
    time: { jdUt: jd, offsetSeconds: t.offsetSeconds, offsetLabel: t.offsetLabel, calendar: t.calendar, ambiguous: t.ambiguous, utc: utcText(jd, t.calendar) },
    points: sky.points, cusps: sky.cusps, asc: sky.asc, mc: sky.mc,
    siderealTime: (((sweph.sidtime(jd) + at.lon / 15) % 24) + 24) % 24,
    ayanamsha: s.zodiac === 'sidereal' ? ayanamsha(jd) : null,
    aspects: findAspects(sky.points, s), warnings: [...warnings, ...sky.warnings],
  };
}

function ayanamsha(jd: number): number {
  const r = sweph.get_ayanamsa_ex_ut(jd, SWIEPH);
  if (r.flag < 0) throw new Error(r.error);
  return r.data;
}
