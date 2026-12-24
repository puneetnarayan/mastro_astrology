import { computeChart, equatorial, frameAt, obliquity } from './engine';
import { BirthDataError } from './time';
import { ASPECTS, BODIES, PD_KEYS, norm360, type AspectKey, type Birth, type PdKey, type PdMethod, type Place, type PointKey, type Settings } from './types';
import { YEAR } from './forecast';

const R = Math.PI / 180, sin = (x: number) => Math.sin(x * R), cos = (x: number) => Math.cos(x * R), tan = (x: number) => Math.tan(x * R);
const asin = (x: number) => Math.asin(x) / R, atan2 = (y: number, x: number) => Math.atan2(y, x) / R;
const half = (x: number) => { const d = norm360(x); return d > 180 ? d - 360 : d; };

export type PdOptions = { method: PdMethod; plane: 'zodiaco' | 'mundo'; key: PdKey; converse: boolean; significators: 'angles' | 'all'; aspects: AspectKey[]; maxAge: number };
export type PdRow = { promissor: PointKey; aspect: AspectKey; side: '' | 'D' | 'S'; significator: PointKey; arc: number; age: number; jd: number };

type Eq = { ra: number; dec: number };
/** Semi-arc position: 0 at the MC, 90 at the Ascendant, 180 at the IC, -90 at the Descendant. Null for circumpolar points. */
export function mundane(p: Eq, armc: number, lat: number): number | null {
  const x = tan(lat) * tan(p.dec);
  if (Math.abs(x) >= 1) return null;
  const day = 90 + asin(x), md = half(p.ra - armc), a = Math.abs(md);
  return a <= day ? (90 * md) / day : Math.sign(md) * (180 - (90 * (180 - a)) / (180 - day));
}
/** Meridian distance at which a point of this declination has the given semi-arc position. */
function mdAt(m: number, dec: number, lat: number): number | null {
  const x = tan(lat) * tan(dec);
  if (Math.abs(x) >= 1) return null;
  const day = 90 + asin(x), h = half(m), a = Math.abs(h);
  return a <= 90 ? (h * day) / 90 : Math.sign(h) * (180 - ((180 - a) * (180 - day)) / 90);
}
/** Regiomontanus position: the circle through the point and the north and south points of the horizon, measured where it cuts the equator. Same zero and sense as `mundane`. */
export function circle(p: Eq, armc: number, lat: number): number {
  const md = p.ra - armc;
  return atan2(cos(lat) * cos(p.dec) * sin(md), sin(lat) * sin(p.dec) + cos(lat) * cos(p.dec) * cos(md));
}
function mdOnCircle(c: number, dec: number, lat: number): number | null {
  // cosφ·sin(md)·cos c = sin c·(sinφ·tanδ + cosφ·cos md)
  const A = cos(lat) * cos(c), B = -sin(c) * cos(lat), C = sin(c) * sin(lat) * tan(dec), r = Math.hypot(A, B);
  if (Math.abs(C) > r) return null;
  const base = atan2(B, A), u = asin(C / r);
  return [u - base, 180 - u - base].find((md) => Math.abs(half(circle({ ra: md, dec }, 0, lat) - c)) < 1e-6) ?? null;
}

/** Arc by which the sky turns to carry the promissor to the significator's place (offset by `aspect` degrees in the mundane circle). */
export function directArc(p: Eq, sig: Eq, armc: number, lat: number, method: PdMethod, aspect = 0): number | null {
  let md: number | null;
  if (method === 'regio') md = mdOnCircle(circle(sig, armc, lat) + aspect, p.dec, lat);
  else {
    const m = mundane(sig, armc, lat);
    if (m === null) return null;
    if (method === 'semiarc') md = mdAt(m + aspect, p.dec, lat);
    else {
      // Pole of the significator: its ascensional difference reduced in proportion to its distance from the meridian.
      const ad = asin(tan(lat) * tan(sig.dec)), k = (Math.abs(half(m)) <= 90 ? Math.abs(half(m)) : 180 - Math.abs(half(m))) / 90;
      const pole = Math.abs(sig.dec) < 1e-6 ? k * tan(lat) : sin(ad * k) / tan(sig.dec), x = pole * tan(p.dec);
      if (Math.abs(x) > 1) return null;
      // Oblique ascension east of the meridian, oblique descension west of it.
      const east = half(m) >= 0 ? 1 : -1;
      return norm360(p.ra - east * asin(x) - (sig.ra - east * asin(pole * tan(sig.dec))));
    }
  }
  return md === null ? null : norm360(p.ra - armc - md);
}

export function primaryDirections(birth: Birth, relocate: Place | null, o: PdOptions, s: Settings): PdRow[] {
  if (!birth.timeKnown) throw new BirthDataError('Primary directions need a birth time');
  if (o.method === 'pole' && o.plane === 'mundo' && o.aspects.some((a) => a !== 'conjunction')) throw new BirthDataError('Under the pole, mundane directions are offered for conjunctions only. Choose the zodiacal plane or another method for other aspects.');
  // Directions do not depend on the zodiac: tropical positions are used throughout.
  const at = relocate ?? birth, c = computeChart(birth, { ...s, zodiac: 'tropical', vertex: false }, at), jd = c.time.jdUt, eps = obliquity(jd), f = frameAt(jd, at.lat, at.lon, s);
  const onEcliptic = (lon: number): Eq => equatorial(norm360(lon), 0, eps), zod = o.plane === 'zodiaco';
  const eq = (p: (typeof c.points)[number]): Eq => (zod ? onEcliptic(p.lon) : { ra: p.ra, dec: p.dec });
  const rate = PD_KEYS[o.key].rate, rows: PdRow[] = [];
  for (const sig of c.points) {
    if (o.significators === 'angles' && sig.key in BODIES) continue;
    for (const p of c.points) {
      if (p.key === sig.key || !(p.key in BODIES)) continue;
      for (const aspect of o.aspects) for (const side of ASPECTS[aspect].angle % 180 ? ([1, -1] as const) : ([1] as const)) {
        const a = ASPECTS[aspect].angle * side;
        const d = zod ? directArc(onEcliptic(p.lon + a), eq(sig), f.armc, at.lat, o.method) : directArc(eq(p), eq(sig), f.armc, at.lat, o.method, -a);
        if (d === null) continue;
        const arc = o.converse ? norm360(-d) : d, age = arc / rate;
        if (age <= o.maxAge) rows.push({ promissor: p.key, aspect, side: ASPECTS[aspect].angle % 180 ? (side > 0 ? 'S' : 'D') : '', significator: sig.key, arc, age, jd: jd + age * YEAR });
      }
    }
  }
  return rows.sort((x, y) => x.arc - y.arc);
}
