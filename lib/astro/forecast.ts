import { crossAspects, findAspects } from './aspects';
import { bodyId, computeChart, ayan, frameAt, frameFromMc, houseOf, instant, obliquity, positions, setZodiac, siderealSun, sun, tropical, utcText, type Frame, type Sky } from './engine';
import {
  BODIES, METHODS, NAIBOD, SIGNS, arc, isDated, norm360, type Birth, type BodyKey, type ForecastResult, type Method, type Moment, type Place, type Point, type PointKey, type Ring, type RingResult, type Settings,
} from './types';

/** Mean tropical year and sidereal month, in days. */
export const YEAR = 365.2422, MONTH = 27.321661, BIJA = 0.99727;

/** The nth return of the Sun to its natal place (n = 0 is birth). With `precession`, the return is to the same place among the stars. */
export function solarReturn(jdNatal: number, n: number, precession = false): number {
  const at = precession ? siderealSun : sun, target = at(jdNatal).lon;
  let jd = jdNatal + n * (precession ? 365.25636 : YEAR);
  for (let i = 0; i < 12; i++) {
    const s = at(jd), d = arc(s.lon, target) / s.speed;
    jd += d;
    if (Math.abs(d) < 1e-8) break;
  }
  return jd;
}

/** Scans ask for the same few returns thousands of times. */
const kept = new Map<string, number>();
function keptReturn(jdNatal: number, n: number): number {
  const id = `${jdNatal}|${n}`, old = kept.get(id);
  if (old !== undefined) return old;
  if (kept.size > 1000) kept.clear();
  const jd = solarReturn(jdNatal, n);
  kept.set(id, jd);
  return jd;
}

/** Completed solar returns and the fraction of the current one. */
export function solarAge(jdNatal: number, jd: number) {
  let n = Math.floor((jd - jdNatal) / YEAR + 1e-9), a = keptReturn(jdNatal, n), b = keptReturn(jdNatal, n + 1);
  if (jd < a - 1e-7) { n--; b = a; a = keptReturn(jdNatal, n); } else if (jd >= b - 1e-7) { n++; a = b; b = keptReturn(jdNatal, n + 1); }
  return { n, frac: Math.min(1, Math.max(0, (jd - a) / (b - a))) };
}
/** Arc from the natal to the progressed Sun, counted without wrapping. */
const sunArc = (jdNatal: number, jdProg: number) => (jdProg >= jdNatal ? norm360(sun(jdProg).lon - sun(jdNatal).lon) : -norm360(sun(jdNatal).lon - sun(jdProg).lon));

/** Progressed instant for SP and TP, and the instant whose Sun gives the arc for SA. */
export function progressedJd(m: 'SP' | 'SA' | 'TP', jdNatal: number, jd: number, s: Settings): number {
  const f = s.forecast, age = (jd - jdNatal) / YEAR;
  if (m === 'SA') return jdNatal + age * (f.saConverse ? -1 : 1);
  if (m === 'SP') return jdNatal + age * (f.spConverse ? -1 : 1) * (f.spBija && f.spAngles !== '361' ? BIJA : 1);
  const t = (jd - jdNatal) / MONTH;
  return jdNatal + (f.tpType === 1 ? Math.floor(t + 1e-9) : t);
}
/** Arc added to every natal position by SA, PF and SD. */
export function directedArc(m: 'SA' | 'PF' | 'SD', jdNatal: number, jd: number, s: Settings): number {
  if (m === 'SA') return sunArc(jdNatal, progressedJd('SA', jdNatal, jd, s));
  const { n, frac } = solarAge(jdNatal, jd), f = s.forecast;
  return m === 'PF' ? 30 * (n + frac) : f.sdStep * (f.sdContinuous ? n + frac : n) * (f.sdConverse ? -1 : 1);
}
export const transitJd = (jdNatal: number, jd: number, s: Settings) => (s.forecast.trConverse ? 2 * jdNatal - jd : jd);

type Natal = { birth: Birth; at: { lat: number; lon: number }; jd: number; sky: Sky };

function progressedFrame(n: Natal, jdProg: number, angles: Settings['forecast']['spAngles'], s: Settings): Frame {
  if (angles === '361') return frameAt(jdProg, n.at.lat, n.at.lon, s);
  const base = frameAt(n.jd, n.at.lat, n.at.lon, s);
  const a = angles === 'naibod' ? (jdProg - n.jd) * NAIBOD : sunArc(n.jd, jdProg);
  if (angles === 'sa') return { ...base, cusps: base.cusps.map((c) => norm360(c + a)), asc: norm360(base.asc + a), mc: norm360(base.mc + a), vertex: norm360(base.vertex + a) };
  return frameFromMc(norm360(base.mc + a), n.at.lat, obliquity(jdProg), s);
}

function direct(n: Natal, a: number): Sky {
  const cusps = n.sky.cusps?.map((c) => norm360(c + a)) ?? null;
  const points = n.sky.points.map((p) => ({ ...p, lon: norm360(p.lon + a), speed: 0 }));
  return { points, cusps, asc: n.sky.asc === null ? null : norm360(n.sky.asc + a), mc: n.sky.mc === null ? null : norm360(n.sky.mc + a), warnings: [] };
}
const deg = (x: number) => { const t = Math.round(Math.abs(x) * 60); return `${x < 0 ? '-' : ''}${Math.floor(t / 60)}°${String(t % 60).padStart(2, '0')}′`; };
const SP_NAMES = { arc: 'solar arc', naibod: 'Naibod', sa: 'like SA', 361: '361°' } as const;

function ringOf(r: Ring, n: Natal, when: Moment, s: Settings): RingResult {
  const f = s.forecast, known = n.birth.timeKnown;
  let sky: Sky, jd: number | null = null, a: number | null = null, label: string = METHODS[r.method], detail = '', warnings: string[] = [];
  let rate: (p: Point) => number | null = () => null;
  const isBody = (p: Point) => p.key in BODIES;
  switch (r.method) {
    case 'TR':
      jd = transitJd(n.jd, when.jd, s);
      sky = positions(jd, frameAt(jd, when.lat, when.lon, s), s);
      if (f.trConverse) { label += ' (converse)'; detail = `${utcText(jd)} UTC`; }
      rate = (p) => (isBody(p) ? p.speed * (f.trConverse ? -1 : 1) : null);
      break;
    case 'SP': case 'TP': {
      jd = progressedJd(r.method, n.jd, when.jd, s);
      const angles = r.method === 'SP' ? f.spAngles : f.tpAngles, back = r.method === 'SP' && f.spConverse;
      sky = positions(jd, known ? progressedFrame(n, jd, angles, s) : null, s);
      label += r.method === 'SP' ? `, ${SP_NAMES[angles]}${f.spBija && angles !== '361' ? ', Bija' : ''}${back ? ' (converse)' : ''}` : `, type ${f.tpType}, ${SP_NAMES[angles]}`;
      detail = `${utcText(jd)} UTC`;
      rate = (p) => (isBody(p) ? p.speed * (back ? -1 : 1) : null);
      break;
    }
    case 'SA': case 'PF': case 'SD': {
      a = directedArc(r.method, n.jd, when.jd, s);
      sky = direct(n, a);
      const back = r.method === 'SA' ? f.saConverse : r.method === 'SD' && f.sdConverse;
      if (r.method === 'SD') label += `, ${+f.sdStep.toFixed(4)}° a year, ${f.sdContinuous ? 'continuous' : 'annual'}`;
      if (back) label += ' (converse)';
      detail = `Arc ${deg(a)}`;
      rate = r.method === 'SD' && !f.sdContinuous ? () => null : () => (back ? -1 : 1);
      break;
    }
    case 'SR': {
      jd = returnOfYear(n.jd, r.year, r.precession);
      sky = positions(jd, frameAt(jd, when.lat, when.lon, s), s);
      label = `Solar return ${r.year}${r.precession ? ' (precession corrected)' : ''}`;
      detail = `${utcText(jd)} UTC`;
      if (!known) warnings.push('The birth time is unknown, so the time and houses of this return are not reliable.');
      break;
    }
    case 'SY': {
      const c = computeChart(r.birth, s);
      sky = c; label = `Synastry: ${r.name}`; detail = `${c.time.utc} UTC`; jd = c.time.jdUt;
      break;
    }
  }
  const nat = n.sky.cusps, own = r.method === 'TR' || r.method === 'SY';
  warnings = [...warnings, ...sky.warnings];
  return {
    method: r.method, label, detail, jd, arc: a, cusps: sky.cusps, warnings: [...new Set(warnings)],
    points: sky.points.map((p) => ({ ...p, natalHouse: nat ? houseOf(p.lon, nat) : null })),
    toNatal: crossAspects(sky.points, n.sky.points, rate, s.orbSets[r.method], s),
    own: findAspects(sky.points, s, own ? s.orbs : s.orbSets[r.method], isStill(r.method)),
  };
}
/** Wheels whose points keep their mutual distances, or do not move at all. */
const isStill = (m: Method) => m === 'SA' || m === 'PF' || m === 'SD';

const yearOf = (jd: number) => Number(/^-?\d+/.exec(utcText(jd))![0]);
/** The solar return that falls in a calendar year (UTC). */
export function returnOfYear(jdNatal: number, year: number, precession: boolean): number {
  const n = year - yearOf(jdNatal);
  for (const k of [n, n + 1, n - 1]) { const jd = solarReturn(jdNatal, k, precession); if (yearOf(jd) === year) return jd; }
  return solarReturn(jdNatal, n, precession);
}

export function forecast(birth: Birth, relocate: Place | null, rings: Ring[], when: Moment, s: Settings): ForecastResult {
  const at = relocate ?? birth, natal = computeChart(birth, s, at), jd = natal.time.jdUt;
  const n: Natal = { birth, at, jd, sky: natal };
  setZodiac(s);
  return { natal, rings: rings.map((r) => ringOf(r, n, when, s)), age: (when.jd - jd) / YEAR };
}

/** Longitude (in the chosen zodiac) of a point of a dated wheel as a function of the event date, for date searches. */
export function track(m: Method, key: PointKey, birth: Birth, at: { lat: number; lon: number }, s: Settings): ((jd: number) => number | null) | null {
  if (!isDated(m)) return null;
  const jd0 = instant(birth).jdUt;
  setZodiac(s);
  if (m === 'SA' || m === 'PF' || m === 'SD') {
    const p = computeChart(birth, s, at).points.find((x) => x.key === key);
    return p ? (jd) => norm360(p.lon + directedArc(m, jd0, jd, s)) : null;
  }
  const inner = (jd: number) => (m === 'TR' ? transitJd(jd0, jd, s) : progressedJd(m, jd0, jd, s));
  if (key in BODIES) {
    const id = bodyId(key as BodyKey, s), add = key === 'southNode' ? 180 : 0;
    return (jd) => { const t = inner(jd), r = tropical(t, id); return r && norm360(r.lon + add - ayan(t, s)); };
  }
  const n: Natal = { birth, at, jd: jd0, sky: computeChart(birth, s, at) };
  if (m !== 'TR' && !birth.timeKnown) return null;
  return (jd) => {
    const t = inner(jd), f = m === 'TR' ? frameAt(t, at.lat, at.lon, s) : progressedFrame(n, t, m === 'SP' ? s.forecast.spAngles : s.forecast.tpAngles, s);
    return norm360((key === 'asc' ? f.asc : key === 'mc' ? f.mc : f.vertex) - ayan(t, s));
  };
}

const TRAD = ['mars', 'venus', 'mercury', 'moon', 'sun', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'saturn', 'jupiter'] as const;
const MODERN: Partial<Record<(typeof SIGNS)[number], BodyKey>> = { scorpio: 'pluto', aquarius: 'uranus', pisces: 'neptune' };
export type Ascendant = { lon: number; natalHouse: number | null; ruler: BodyKey; modern: BodyKey | null };
export type AnnualHit = { a: PointKey; b: PointKey; jd: number; arc: number };
export type ReturnReport = { jd: number; next: number; age: number; sr: Ascendant; profection: Ascendant | null; total: number; hits: AnnualHit[] };

/** Ascendants of the return, and the return rotated steadily until the next one ("annual directions"). */
export function returnReport(birth: Birth, relocate: Place | null, year: number, precession: boolean, at: Place, ref: 'mc' | 'asc', s: Settings): ReturnReport {
  const natal = computeChart(birth, s, relocate ?? birth), jd0 = natal.time.jdUt;
  const jd = returnOfYear(jd0, year, precession), next = returnOfYear(jd0, year + 1, precession);
  const age = Math.round((jd - jd0) / YEAR);
  const one = positions(jd, frameAt(jd, at.lat, at.lon, s), s), two = positions(next, frameAt(next, at.lat, at.lon, s), s);
  const describe = (lon: number): Ascendant => { const i = Math.floor(lon / 30); return { lon, natalHouse: natal.cusps ? houseOf(lon, natal.cusps) : null, ruler: TRAD[i], modern: MODERN[SIGNS[i]] ?? null }; };
  const total = 360 + norm360(two[ref]! - one[ref]!);
  const pts = one.points.filter((p) => p.key !== 'vertex').map((p) => ({ key: p.key, lon: p.key === 'mc' && ref === 'asc' ? norm360(one.asc! + 270) : p.lon }));
  const hits = pts.flatMap((p) => pts.filter((q) => q.key !== p.key).flatMap((q) => {
    const d = norm360(q.lon - p.lon);
    return [d, d + 360].filter((x) => x <= total).map((x) => ({ a: p.key, b: q.key, arc: x, jd: jd + (x / total) * (next - jd) }));
  })).sort((x, y) => x.jd - y.jd);
  return { jd, next, age, sr: describe(one.asc!), profection: natal.asc === null ? null : describe(norm360(natal.asc + 30 * age)), total, hits };
}
