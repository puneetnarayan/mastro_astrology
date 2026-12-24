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

/** Synchronous on purpose: Swiss Ephemeris keeps the sidereal mode in global state. */
export function computeChart(b: Birth, s: Settings): ChartResult {
  const t = resolveTime(b, (jd, lon) => {
    const r = sweph.lat_to_lmt(jd, lon);
    if (r.flag < 0) throw new Error(r.error);
    return r.data;
  });
  const jd = t.jdUt, warnings = [...t.warnings];
  const sidereal = s.zodiac === 'sidereal';
  if (sidereal) sweph.set_sid_mode(s.ayanamsha, 0, 0);
  const zod = sidereal ? SIDEREAL : 0;

  let cusps: number[] | null = null, asc: number | null = null, mc: number | null = null, vertex: number | null = null;
  if (b.timeKnown) {
    const h = sweph.houses_ex2(jd, zod, b.lat, b.lon, s.houseSystem);
    if (h.flag < 0) warnings.push('This house system cannot be calculated at this latitude. Porphyry houses are shown instead.');
    cusps = Array.from(h.data.houses).slice(0, 12);
    [asc, mc, , vertex] = h.data.points;
  } else warnings.push('Birth time unknown: positions are for noon, and houses and angles are not shown. The Moon can be up to about 7° from the position shown.');

  const points: Point[] = [];
  let moshier = false;
  const missing: string[] = [];
  for (const key of Object.keys(BODIES) as BodyKey[]) {
    if (!s.bodies.includes(key)) continue;
    const id = key === 'node' || key === 'southNode' ? (s.trueNode ? 11 : 10) : key === 'lilith' ? (s.trueLilith ? 13 : 12) : BODIES[key].id;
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

  if (cusps && asc !== null && mc !== null) {
    const eps = sweph.calc_ut(jd, -1, 0).data[0];
    const ayan = sidereal ? ayanamsha(jd) : 0;
    const add = (key: PointKey, lon: number, house: number) => {
      const eq = sweph.cotrans([norm360(lon + ayan), 0, 1], -eps);
      points.push({ key, lon, lat: 0, ra: norm360(eq[0]), dec: eq[1], dist: null, speed: 0, house });
    };
    add('asc', asc, houseOf(asc, cusps));
    add('mc', mc, houseOf(mc, cusps));
    if (s.vertex && vertex !== null) add('vertex', vertex, houseOf(vertex, cusps));
  }

  const u = civilDate(jd, t.calendar);
  const p2 = (n: number) => String(n).padStart(2, '0');
  return {
    time: {
      jdUt: jd, offsetSeconds: t.offsetSeconds, offsetLabel: t.offsetLabel, calendar: t.calendar, ambiguous: t.ambiguous,
      utc: `${u.year}-${p2(u.month)}-${p2(u.day)} ${p2(u.hour)}:${p2(u.minute)}:${p2(u.second)}`,
    },
    points, cusps, asc, mc,
    siderealTime: (((sweph.sidtime(jd) + b.lon / 15) % 24) + 24) % 24,
    ayanamsha: sidereal ? ayanamsha(jd) : null,
    aspects: findAspects(points, s), warnings,
  };
}

function ayanamsha(jd: number): number {
  const r = sweph.get_ayanamsa_ex_ut(jd, SWIEPH);
  if (r.flag < 0) throw new Error(r.error);
  return r.data;
}
