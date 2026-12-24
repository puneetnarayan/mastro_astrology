/** Data that needs the ephemeris beyond the chart itself: day data, planes, nodes, stars, lunations, eclipses and the ephemeris table. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import sweph from 'sweph';
import { frameAt, setZodiac, sun, tropical, bodyId, ayan, obliquity, equatorial } from './engine';
import { CHALDEAN, type Trad } from './analysis';
import { findCrossing } from './search';
import { BODIES, norm360, type BodyKey, type Moment, type Point, type PointKey, type Settings } from './types';

const SWIEPH = 2, SPEED = 256, HELCTR = 8, EQUATORIAL = 2048;
const RISE = 1, SET = 2;
type Geo = { lat: number; lon: number };
const SUN = (jd: number) => sun(jd).lon, MOON = (jd: number) => tropical(jd, 1)!.lon;
const elong = (jd: number) => norm360(MOON(jd) - SUN(jd));

/** Next rising or setting of the Sun's upper limb, refraction included; null when it does not happen. */
export function sunEvent(jd: number, kind: typeof RISE | typeof SET, g: Geo): number | null {
  const r = sweph.rise_trans(jd, 0, '', SWIEPH, kind, [g.lon, g.lat, 0], 1013.25, 15);
  return r.flag < 0 || !r.data || r.data > jd + 1.1 ? null : r.data;
}
/** Horizontal position; azimuth from the north, clockwise. */
export function horizontal(jd: number, g: Geo, ra: number, dec: number) { const r = sweph.azalt(jd, 1, [g.lon, g.lat, 0], 0, 0, [ra, dec, 1]); return { az: norm360(r[0] + 180), alt: r[1] }; }
const altitude = (jd: number, g: Geo, id: number) => { const e = sweph.calc_ut(jd, id, SWIEPH | EQUATORIAL).data; return horizontal(jd, g, e[0], e[1]).alt; };

const PHASES = ['New Moon', 'Crescent', 'First quarter', 'Gibbous', 'Full Moon', 'Disseminating', 'Last quarter', 'Balsamic'];
const WEEK: Trad[] = ['moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'sun'];
export type DayData = {
  /** Sidereal offset of the preferred ayanamsha (Lahiri when the zodiac is tropical), and of Raman's. */
  ayanamsha: number; raman: number; obliquity: number; day: boolean; placidus: number[];
  sunrise: number | null; sunset: number | null; dayRuler: Trad | null; hourRuler: Trad | null; hour: number | null; hours: { start: number; ruler: Trad; day: boolean }[];
  elongation: number; phase: string; lit: number;
  syzygy: { jd: number; full: boolean; lon: number }; angles: { key: PointKey; asc: number | null; mc: number | null; dsc: number | null; ic: number | null }[];
};
const offset = (jd: number, sid: number) => { sweph.set_sid_mode(sid, 0, 0); const r = sweph.get_ayanamsa_ex_ut(jd, SWIEPH); return r.data; };

/** `from` is the local midnight the angle times are counted from; `weekday` is 0 for Monday at the last sunrise. */
export function dayData(m: Moment, from: number, offsetDays: number, s: Settings): DayData {
  const { jd } = m, a = offset(jd, s.zodiac === 'sidereal' ? s.ayanamsha : 1), raman = offset(jd, 3);
  setZodiac(s);
  // The planetary day runs from sunrise to sunrise.
  let rise = sunEvent(jd - 1.05, RISE, m);
  if (rise !== null) { const next = sunEvent(rise + 0.5, RISE, m); if (next !== null && next <= jd) rise = next; }
  if (rise !== null && rise > jd) rise = null;
  const set = rise === null ? null : sunEvent(rise + 0.001, SET, m), next = set === null ? null : sunEvent(set, RISE, m);
  let dayRuler: Trad | null = null, hours: DayData['hours'] = [], hour: number | null = null;
  if (rise !== null && set !== null && next !== null) {
    dayRuler = WEEK[Math.floor(rise + offsetDays + 0.5) % 7];
    const i0 = CHALDEAN.indexOf(dayRuler);
    hours = Array.from({ length: 24 }, (_, i) => ({ start: i < 12 ? rise! + ((set - rise!) * i) / 12 : set + ((next - set) * (i - 12)) / 12, ruler: CHALDEAN[(i0 + i) % 7], day: i < 12 }));
    hour = hours.findLastIndex((h) => h.start <= jd);
  }
  const e = elong(jd), full = e >= 180, target = full ? 180 : 0;
  const hit = findCrossing(elong, [target], jd, -1, 0.5, jd - 32), sy = hit?.jd ?? jd;
  // For a Full Moon the light above the horizon is used, as Ptolemy advises.
  const syLon = !full || altitude(sy, m, 0) > 0 ? SUN(sy) : MOON(sy);
  const angles = s.bodies.filter((k) => k !== 'southNode').map((key) => {
    const id = bodyId(key, s), cross = (w: 'asc' | 'mc', t: number) => findCrossing((x) => { const p = tropical(x, id); return p && norm360(p.lon - frameAt(x, m.lat, m.lon, s)[w]); }, [t], from, 1, 0.03, from + 1.01)?.jd ?? null;
    return { key: key as PointKey, asc: cross('asc', 0), mc: cross('mc', 0), dsc: cross('asc', 180), ic: cross('mc', 180) };
  });
  return {
    ayanamsha: a, raman, obliquity: obliquity(jd), day: altitude(jd, m, 0) > 0, placidus: frameAt(jd, m.lat, m.lon, { ...s, houseSystem: 'P' }).cusps.map((c) => norm360(c - ayan(jd, s))),
    sunrise: rise, sunset: set, dayRuler, hourRuler: hour === null || hour < 0 ? null : hours[hour].ruler, hour: hour === null || hour < 0 ? null : hour, hours,
    elongation: e, phase: PHASES[Math.floor(e / 45)], lit: sweph.pheno_ut(jd, 1, SWIEPH).data[1], syzygy: { jd: sy, full, lon: norm360(syLon - ayan(sy, s)) }, angles,
  };
}

export type Planes = { key: PointKey; az: number; alt: number; dist: number | null; speed: number; speedPercent: number | null }[];
/** Mean daily motions in longitude, in degrees; geocentric means of Mercury and Venus equal the Sun's. */
const MEAN: Partial<Record<BodyKey, number>> = { sun: 0.98565, moon: 13.17640, mercury: 0.98565, venus: 0.98565, mars: 0.52403, jupiter: 0.08309, saturn: 0.03346, uranus: 0.01173, neptune: 0.00598, pluto: 0.00397, chiron: 0.0195 };
export const planes = (m: Moment, pts: Pick<Point, 'key' | 'ra' | 'dec' | 'dist' | 'speed'>[]): Planes => pts.map((p) => ({ key: p.key, ...horizontal(m.jd, m, p.ra, p.dec), dist: p.dist, speed: p.speed, speedPercent: p.key in BODIES && MEAN[p.key as BodyKey] ? (p.speed / MEAN[p.key as BodyKey]!) * 100 : null }));

export type NodeRow = { key: BodyKey; helio: number[]; geo: number[] };
/** Ascending node, descending node, perihelion and aphelion, seen from the Sun and from the Earth. */
export function nodes(jd: number, s: Settings): NodeRow[] {
  setZodiac(s);
  const a = ayan(jd, s), get = (id: number, flag: number) => { const r = sweph.nod_aps_ut(jd, id, SWIEPH | flag, 1).data; return [r.ascending, r.descending, r.perihelion, r.aphelion].map((x) => norm360(x[0] - a)); };
  return (['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'] as const).map((key) => ({ key, helio: get(BODIES[key].id, HELCTR), geo: get(BODIES[key].id, 0) }));
}

export const URANIAN = ['Cupido', 'Hades', 'Zeus', 'Kronos', 'Apollon', 'Admetos', 'Vulkanus', 'Poseidon'];
export type Extra = { name: string; lon: number; lat: number; speed: number; dec: number };
export function uranian(jd: number, s: Settings): Extra[] {
  setZodiac(s);
  return URANIAN.map((name, i) => { const p = sweph.calc_ut(jd, 40 + i, SWIEPH | SPEED).data; return { name, lon: norm360(p[0] - ayan(jd, s)), lat: p[1], speed: p[3], dec: equatorial(p[0], p[1], obliquity(jd)).dec }; });
}

/** Bright stars and the ones used most in astrology: catalogue designation and usual name. */
const STARS: [string, string][] = [[',alAnd', 'Alpheratz'], [',beAnd', 'Mirach'], [',ga-1And', 'Almach'], [',alAri', 'Hamal'], [',beAri', 'Sheratan'], [',bePer', 'Algol'], [',alPer', 'Mirfak'], [',etTau', 'Alcyone (Pleiades)'], [',alTau', 'Aldebaran'], [',beTau', 'El Nath'], [',alCet', 'Menkar'], [',beCet', 'Deneb Kaitos'], [',alEri', 'Achernar'],
  [',beOri', 'Rigel'], [',alOri', 'Betelgeuse'], [',gaOri', 'Bellatrix'], [',epOri', 'Alnilam'], [',alAur', 'Capella'], [',alCMa', 'Sirius'], [',alCar', 'Canopus'], [',alGem', 'Castor'], [',beGem', 'Pollux'], [',gaGem', 'Alhena'], [',alCMi', 'Procyon'], [',alHya', 'Alphard'], [',alLeo', 'Regulus'], [',deLeo', 'Zosma'], [',beLeo', 'Denebola'],
  [',alUMa', 'Dubhe'], [',etUMa', 'Alkaid'], [',alUMi', 'Polaris'], [',epVir', 'Vindemiatrix'], [',alVir', 'Spica'], [',alBoo', 'Arcturus'], [',gaCrv', 'Gienah'], [',deCrv', 'Algorab'], [',alCru', 'Acrux'], [',beCen', 'Hadar'], [',alCen', 'Rigil Kentaurus'], [',al-2Lib', 'Zuben Elgenubi'], [',beLib', 'Zuben Eschamali'], [',alCrB', 'Alphecca'], [',alSer', 'Unukalhai'],
  [',deSco', 'Dschubba'], [',be-1Sco', 'Acrab'], [',alSco', 'Antares'], [',laSco', 'Shaula'], [',alOph', 'Ras Alhague'], [',alLyr', 'Vega'], [',alAql', 'Altair'], [',alCyg', 'Deneb Adige'], [',be-1Cyg', 'Albireo'], [',alPsA', 'Fomalhaut'], [',deCap', 'Deneb Algedi'], [',beAqr', 'Sadalsuud'], [',alAqr', 'Sadalmelik'], [',alPeg', 'Markab'], [',bePeg', 'Scheat'], [',gaPeg', 'Algenib'], [',SgrA*', 'Galactic centre']];
export type Star = { name: string; lon: number; lat: number; dec: number; mag: number | null };
let known: Set<string> | null = null;
export function stars(jd: number, s: Settings): Star[] {
  known ??= new Set(readFileSync(path.join(process.cwd(), 'ephe', 'sefstars.txt'), 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split(',')[1]?.trim()));
  setZodiac(s);
  return STARS.filter(([id]) => known!.has(id.slice(1))).map(([id, name]) => {
    const e = sweph.fixstar2_ut(id, jd, SWIEPH), q = sweph.fixstar2_ut(id, jd, SWIEPH | EQUATORIAL), mag = sweph.fixstar2_mag(id);
    if (e.flag < 0) throw new Error(e.error);
    return { name, lon: norm360(e.data[0] - ayan(jd, s)), lat: e.data[1], dec: q.data[1], mag: name === 'Galactic centre' || mag.flag < 0 ? null : mag.data };
  }).sort((a, b) => a.lon - b.lon);
}
export const missingStars = (jd: number, s: Settings) => STARS.length - stars(jd, s).length;

export type Lunation = { jd: number; phase: 0 | 90 | 180 | 270; lon: number };
export function lunations(from: number, to: number, s: Settings): Lunation[] {
  setZodiac(s);
  const out: Lunation[] = [];
  for (let jd = from; ;) {
    const h = findCrossing(elong, [0, 90, 180, 270], jd, 1, 0.5, to);
    if (!h) return out;
    out.push({ jd: h.jd, phase: h.target as Lunation['phase'], lon: norm360(MOON(h.jd) - ayan(h.jd, s)) });
    jd = h.jd;
  }
}

export type Eclipse = { jd: number; type: string; lon: number };
export function eclipses(kind: 'solar' | 'lunar', from: number, count: number, back: boolean, s: Settings): Eclipse[] {
  setZodiac(s);
  const out: Eclipse[] = [];
  for (let jd = from; out.length < count;) {
    const r = kind === 'solar' ? sweph.sol_eclipse_when_glob(jd, SWIEPH, 0, back) : sweph.lun_eclipse_when(jd, SWIEPH, 0, back), t = r.data[0], f = r.flag;
    if (f < 0 || !t) break;
    out.push({ jd: t, type: f & 32 ? 'Hybrid (annular-total)' : f & 4 ? 'Total' : f & 8 ? 'Annular' : f & 16 ? 'Partial' : 'Penumbral', lon: norm360(tropical(t, kind === 'solar' ? 0 : 1)!.lon - ayan(t, s)) });
    jd = t + (back ? -10 : 10);
  }
  return out;
}

export type EphemerisRow = { jd: number; p: ({ lon: number; dec: number; speed: number } | null)[] };
/** Bodies of the table; from the Sun, the Sun's column shows the Earth and lunar points are left out. */
export const ephemerisBodies = (s: Settings, helio: boolean) => s.bodies.filter((k) => k !== 'southNode' && !(helio && (k === 'moon' || k === 'node' || k === 'lilith')));
export function ephemeris(jds: number[], helio: boolean, s: Settings): EphemerisRow[] {
  setZodiac(s);
  const keys = ephemerisBodies(s, helio);
  return jds.map((jd) => {
    const a = ayan(jd, s), flag = SWIEPH | SPEED | (helio ? HELCTR : 0);
    return { jd, p: keys.map((k) => {
      const id = helio && k === 'sun' ? 14 : bodyId(k, s), l = sweph.calc_ut(jd, id, flag), q = sweph.calc_ut(jd, id, flag | EQUATORIAL);
      return l.flag < 0 || q.flag < 0 ? null : { lon: norm360(l.data[0] - a), dec: q.data[1], speed: l.data[3] };
    }) };
  });
}
