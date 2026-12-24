/** Analysis that needs only the positions of a chart. Runs in the browser. */
import { findAspects } from './aspects';
import { ASPECTS, BODIES, SIGNS, arc, norm360, type Aspect, type AspectKey, type BodyKey, type ChartResult, type Point, type PointKey, type Settings } from './types';

export const signOf = (lon: number) => Math.floor(norm360(lon) / 30) % 12;
export const houseIn = (lon: number, cusps: number[]) => { const i = cusps.findIndex((c, k) => norm360(lon - c) < norm360(cusps[(k + 1) % 12] - c)); return i < 0 ? 1 : i + 1; };
const lonOf = (pts: Point[], k: PointKey) => pts.find((p) => p.key === k)?.lon;

// ---- Midpoints and harmonics
/** Near midpoint, on the shorter arc. */
export const midpoint = (a: number, b: number) => norm360(a + arc(a, b) / 2);
/** Distance from the nearest multiple of `mod`, signed. */
export const offMod = (x: number, mod: number) => { const r = ((x % mod) + mod) % mod; return r > mod / 2 ? r - mod : r; };
export type Midpoint = { a: PointKey; b: PointKey; lon: number };
export type MidpointHit = Midpoint & { with: PointKey; angle: number; orb: number; applying: boolean | null };
export const midpoints = (pts: Point[]): Midpoint[] => pts.flatMap((p, i) => pts.slice(i + 1).filter((q) => !(p.key === 'node' && q.key === 'southNode')).map((q) => ({ a: p.key, b: q.key, lon: midpoint(p.lon, q.lon) })));
/** Points on a midpoint directly or at a multiple of `mod` (180, 90, 45 or 22.5 degrees). */
export function midpointHits(from: Point[], to: Point[], mod: number, orb: number): MidpointHit[] {
  const speed = (k: PointKey, l: Point[]) => (k in BODIES ? l.find((p) => p.key === k)!.speed : null);
  return midpoints(from).flatMap((m) => to.filter((p) => from !== to || (p.key !== m.a && p.key !== m.b)).flatMap((p) => {
    const off = offMod(p.lon - m.lon, mod);
    if (Math.abs(off) > orb) return [];
    const va = speed(m.a, from), vb = speed(m.b, from), vp = speed(p.key, to), rate = va === null || vb === null || vp === null ? null : vp - (va + vb) / 2;
    return [{ ...m, with: p.key, angle: Math.round(Math.abs(arc(m.lon, p.lon - off)) * 10) / 10, orb: Math.abs(off), applying: rate === null ? null : off * rate < 0 }];
  })).sort((x, y) => x.orb - y.orb);
}
export function harmonicChart(c: ChartResult, n: number, s: Settings): ChartResult {
  const points = c.points.map((p) => ({ ...p, lon: norm360(p.lon * n), speed: p.speed * n, house: null }));
  return { ...c, points, cusps: null, asc: c.asc === null ? null : norm360(c.asc * n), mc: c.mc === null ? null : norm360(c.mc * n), aspects: findAspects(points, s) };
}
/** The simplest harmonic (up to 12) whose fraction k/n of the circle matches the angle. */
export function simplestHarmonic(angle: number, orb = 1): { n: number; k: number; off: number } | null {
  for (let n = 1; n <= 12; n++) { const k = Math.round((angle * n) / 360), off = angle - (k * 360) / n; if (Math.abs(off) <= orb) return { n, k, off }; }
  return null;
}

/** The same chart with house `h` counted as house 1. */
export function deriveHouses(c: ChartResult, h: number): ChartResult {
  if (!c.cusps) return c;
  const cusps = c.cusps.map((_, i) => c.cusps![(i + h - 1) % 12]);
  return { ...c, cusps, asc: cusps[0], mc: cusps[9], points: c.points.map((p) => ({ ...p, house: houseIn(p.lon, cusps) })) };
}

// ---- Planetary patterns
export type Pattern = { name: string; points: PointKey[]; aspects: Aspect[]; orb: number };
export function patterns(pts: Point[], orbs: { major: number; minor: number; stellium: number }): Pattern[] {
  const list = pts.filter((p) => p.key !== 'southNode' && p.key !== 'vertex'), n = list.length;
  const at = (i: number, j: number, type: AspectKey): Aspect | null => {
    const angle = Math.abs(arc(list[i].lon, list[j].lon)), orb = Math.abs(angle - ASPECTS[type].angle);
    return orb <= (type === 'quincunx' ? orbs.minor : orbs.major) ? { a: list[i].key, b: list[j].key, type, angle, orb, applying: null } : null;
  };
  const out: Pattern[] = [], seen = new Set<string>();
  const add = (name: string, ids: number[], as: (Aspect | null)[]) => {
    if (as.some((a) => !a)) return;
    const id = name + [...ids].sort((a, b) => a - b).join();
    if (seen.has(id)) return;
    seen.add(id);
    out.push({ name, points: ids.map((i) => list[i].key), aspects: as as Aspect[], orb: Math.max(...as.map((a) => a!.orb)) });
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    if (j === i) continue;
    const opp = at(i, j, 'opposition');
    for (let k = 0; k < n; k++) {
      if (k === i || k === j) continue;
      if (opp) add('T-square', [i, j, k], [opp, at(i, k, 'square'), at(j, k, 'square')]);
      add('Grand trine', [i, j, k], [at(i, j, 'trine'), at(j, k, 'trine'), at(i, k, 'trine')]);
      add('Yod', [i, j, k], [at(i, j, 'sextile'), at(i, k, 'quincunx'), at(j, k, 'quincunx')]);
      if (!opp) continue;
      for (let l = 0; l < n; l++) {
        if (l === i || l === j || l === k) continue;
        add('Grand cross', [i, j, k, l], [opp, at(k, l, 'opposition'), at(i, k, 'square'), at(i, l, 'square'), at(j, k, 'square'), at(j, l, 'square')]);
        // Kite: a grand trine i-k-l with j opposite i.
        add('Kite', [i, j, k, l], [opp, at(i, k, 'trine'), at(i, l, 'trine'), at(k, l, 'trine'), at(j, k, 'sextile'), at(j, l, 'sextile')]);
        add('Mystic rectangle', [i, j, k, l], [opp, at(k, l, 'opposition'), at(i, k, 'trine'), at(j, l, 'trine'), at(i, l, 'sextile'), at(j, k, 'sextile')]);
      }
    }
  }
  // Stellium: at least three planets inside the arc, largest group only.
  const bodies = list.filter((p) => p.key in BODIES && p.key !== 'node' && p.key !== 'lilith');
  const groups = bodies.map((p) => bodies.filter((q) => norm360(q.lon - p.lon) <= orbs.stellium).sort((x, y) => norm360(x.lon - p.lon) - norm360(y.lon - p.lon))).filter((g) => g.length >= 3);
  for (const g of groups) if (!groups.some((h) => h.length > g.length && g.every((p) => h.includes(p)))) out.push({
    name: 'Stellium', points: g.map((p) => p.key), orb: norm360(g[g.length - 1].lon - g[0].lon),
    aspects: g.slice(1).map((p, i) => ({ a: g[i].key, b: p.key, type: 'conjunction' as const, angle: Math.abs(arc(g[i].lon, p.lon)), orb: Math.abs(arc(g[i].lon, p.lon)), applying: null })),
  });
  return out;
}

// ---- Dignities
export const TRADITIONAL = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn'] as const satisfies readonly BodyKey[];
export type Trad = (typeof TRADITIONAL)[number];
export const RULERS: Trad[] = ['mars', 'venus', 'mercury', 'moon', 'sun', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'saturn', 'jupiter'];
export const MODERN_RULERS: BodyKey[] = RULERS.map((r, i) => (({ 7: 'pluto', 10: 'uranus', 11: 'neptune' }) as Record<number, BodyKey>)[i] ?? r);
export const EXALTED: Partial<Record<number, Trad>> = { 0: 'sun', 1: 'moon', 3: 'jupiter', 5: 'mercury', 6: 'saturn', 9: 'mars', 11: 'venus' };
/** Dorothean triplicity rulers: day, night, participating. By element: fire, earth, air, water. */
const TRIPLICITY: [Trad, Trad, Trad][] = [['sun', 'jupiter', 'saturn'], ['venus', 'moon', 'mars'], ['saturn', 'mercury', 'jupiter'], ['venus', 'mars', 'moon']];
/** Terms: ruler and the degree where its term ends. */
const L: Record<string, Trad> = { J: 'jupiter', V: 'venus', M: 'mercury', A: 'mars', S: 'saturn' };
const terms = (l: string[]) => l.map((t) => [...t.matchAll(/([A-Z])(\d+)/g)].map((m) => ({ ruler: L[m[1]], end: Number(m[2]) })));
export const TERMS = {
  egyptian: terms(['J6V12M20A25S30', 'V8M14J22S27A30', 'M6J12V17A24S30', 'A7V13M19J26S30', 'J6V11S18M24A30', 'M7V17J21A28S30', 'S6M14J21V28A30', 'A7V11M19J24S30', 'J12V17M21S26A30', 'M7J14V22S26A30', 'M7V13J20A25S30', 'V12J16M19A28S30']),
  /** As printed by Lilly under Ptolemy's name. */
  ptolemaic: terms(['J6V14M21A26S30', 'V8M15J22S26A30', 'M7J14V21S25A30', 'A6J13M20V27S30', 'S6M13V19J25A30', 'M7V13J18S24A30', 'S6V11J19M24A30', 'A6J14V21M27S30', 'J8V14M19S25A30', 'V6M12J19A25S30', 'S6M12V20J25A30', 'V8J14M20A26S30']),
};
export type DignityOptions = { terms: keyof typeof TERMS; allTriplicity: boolean };
export const DIGNITY_DEFAULT: DignityOptions = { terms: 'egyptian', allTriplicity: false };
export const CHALDEAN: Trad[] = ['saturn', 'jupiter', 'mars', 'sun', 'venus', 'mercury', 'moon'];
export const DIGNITY = { domicile: 5, exaltation: 4, triplicity: 3, term: 2, face: 1 } as const;
export type Dignity = keyof typeof DIGNITY;
export function dignities(lon: number, day: boolean, o = DIGNITY_DEFAULT): Record<Dignity, Trad | null> {
  const s = signOf(lon), d = norm360(lon) - s * 30;
  return {
    domicile: RULERS[s], exaltation: EXALTED[s] ?? null, triplicity: TRIPLICITY[s % 4][day ? 0 : 1],
    term: TERMS[o.terms][s].find((t) => d < t.end)!.ruler, face: CHALDEAN[(2 + s * 3 + Math.floor(d / 10)) % 7],
  };
}
export const debility = (k: Trad, lon: number) => { const o = (signOf(lon) + 6) % 12; return RULERS[o] === k ? 'Detriment' : EXALTED[o] === k ? 'Fall' : null; };

/** Accidental points by house, 1 to 12, as given for Ibn Ezra's almuten. */
const HOUSE_POINTS = [12, 6, 3, 9, 7, 1, 10, 4, 5, 11, 8, 2];
export type AlmutenRow = { label: string; lon: number; by: Record<Dignity, Trad | null>; points: Record<Trad, number> };
/** Points of each planet for one place: its dignities there. With `allTriplicity` the day, night and participating rulers all count. */
export function placePoints(lon: number, day: boolean, o = DIGNITY_DEFAULT): Record<Trad, number> {
  const by = dignities(lon, day, o), p = Object.fromEntries(TRADITIONAL.map((k) => [k, 0])) as Record<Trad, number>;
  for (const d of Object.keys(DIGNITY) as Dignity[]) for (const k of d === 'triplicity' && o.allTriplicity ? TRIPLICITY[signOf(lon) % 4] : [by[d]]) if (k) p[k] += DIGNITY[d];
  return p;
}
export function almuten(pts: Point[], cusps: number[], day: boolean, syzygy: number, dayRuler: Trad | null, hourRuler: Trad | null, o: DignityOptions & { mc?: boolean; accidental?: boolean } = DIGNITY_DEFAULT) {
  const asc = lonOf(pts, 'asc')!, sn = lonOf(pts, 'sun')!, moon = lonOf(pts, 'moon')!;
  const places: [string, number][] = [['Sun', sn], ['Moon', moon], ['Ascendant', asc], ...(o.mc ? [['Midheaven', lonOf(pts, 'mc')!] as [string, number]] : []), ['Lot of Fortune', norm360(asc + (day ? moon - sn : sn - moon))], ['Previous New or Full Moon', syzygy]];
  const rows: AlmutenRow[] = places.map(([label, lon]) => ({ label, lon, by: dignities(lon, day, o), points: placePoints(lon, day, o) }));
  const scores = TRADITIONAL.map((k) => {
    const essential = rows.reduce((t, r) => t + r.points[k], 0);
    const lon = lonOf(pts, k), house = lon === undefined ? 0 : HOUSE_POINTS[houseIn(lon, cusps) - 1], time = (dayRuler === k ? 7 : 0) + (hourRuler === k ? 6 : 0);
    return { key: k, essential, house, time, total: essential + (o.accidental ? house + time : 0) };
  }).sort((a, b) => b.total - a.total);
  return { rows, scores };
}

// ---- Lots
type Term = PointKey | 'fortune' | 'spirit' | number;
/** Day formula: first + second - third. By night the last two change places, except where `fixed`. */
export const LOTS: { key: string; label: string; f: [Term, Term, Term]; night?: [Term, Term, Term]; fixed?: boolean }[] = [
  { key: 'fortune', label: 'Fortune', f: ['asc', 'moon', 'sun'] }, { key: 'spirit', label: 'Spirit', f: ['asc', 'sun', 'moon'] },
  { key: 'eros', label: 'Eros (Venus)', f: ['asc', 'venus', 'spirit'] }, { key: 'necessity', label: 'Necessity (Mercury)', f: ['asc', 'fortune', 'mercury'] },
  { key: 'courage', label: 'Courage (Mars)', f: ['asc', 'fortune', 'mars'] }, { key: 'victory', label: 'Victory (Jupiter)', f: ['asc', 'jupiter', 'spirit'] },
  { key: 'nemesis', label: 'Nemesis (Saturn)', f: ['asc', 'fortune', 'saturn'] }, { key: 'father', label: 'Father', f: ['asc', 'saturn', 'sun'] },
  { key: 'mother', label: 'Mother', f: ['asc', 'moon', 'venus'] }, { key: 'siblings', label: 'Siblings', f: ['asc', 'jupiter', 'saturn'] },
  { key: 'children', label: 'Children', f: ['asc', 'saturn', 'jupiter'] },
  { key: 'exaltation', label: 'Exaltation', f: ['asc', 19, 'sun'], night: ['asc', 33, 'moon'] },
];
export function lots(pts: Point[], day: boolean): { label: string; formula: string; lon: number }[] {
  const at = (t: Term): number | undefined => (typeof t === 'number' ? t : t === 'fortune' || t === 'spirit' ? calc(LOTS.find((x) => x.key === t)!)?.lon : lonOf(pts, t));
  const calc = (l: (typeof LOTS)[number]) => { const [a, b, c] = day ? l.f : l.night ?? [l.f[0], l.f[2], l.f[1]], x = at(a), y = at(b), z = at(c); return x === undefined || y === undefined || z === undefined ? null : { lon: norm360(x + y - z), t: [a, b, c] }; };
  const name = (t: Term) => (typeof t === 'number' ? `${t % 30}° ${t < 30 ? 'Aries' : 'Taurus'}` : t === 'asc' ? 'Asc' : t in BODIES ? BODIES[t as BodyKey].label : t[0].toUpperCase() + t.slice(1));
  return LOTS.flatMap((l) => { const r = calc(l); return r ? [{ label: l.label, formula: `${name(r.t[0])} + ${name(r.t[1])} - ${name(r.t[2])}`, lon: r.lon }] : []; });
}

// ---- Balance and dominance
export const WEIGHT = (k: PointKey) => (k === 'sun' || k === 'moon' || k === 'asc' ? 3 : k === 'mercury' || k === 'venus' || k === 'mars' || k === 'mc' ? 2 : 1);
export const PLANETS10 = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'] as const satisfies readonly BodyKey[];
const counted = (pts: Point[]) => pts.filter((p) => (PLANETS10 as readonly string[]).includes(p.key) || p.key === 'asc' || p.key === 'mc');
export function balance(pts: Point[], cusps: number[] | null) {
  const list = counted(pts), group = (title: string, names: string[], f: (p: Point) => number | null) => ({ title, rows: names.map((name, i) => { const l = list.filter((p) => f(p) === i); return { name, points: l.map((p) => p.key), score: l.reduce((t, p) => t + WEIGHT(p.key), 0) }; }) });
  const house = (p: Point) => (cusps && p.key in BODIES ? houseIn(p.lon, cusps) : null);
  return [
    group('Element', ['Fire', 'Earth', 'Air', 'Water'], (p) => signOf(p.lon) % 4), group('Mode', ['Cardinal', 'Fixed', 'Mutable'], (p) => signOf(p.lon) % 3), group('Polarity', ['Yang', 'Yin'], (p) => signOf(p.lon) % 2),
    ...(cusps ? [group('Houses', ['Angular', 'Succedent', 'Cadent'], (p) => { const h = house(p); return h && (h - 1) % 3; }), group('Quadrant', ['Houses 1-3', 'Houses 4-6', 'Houses 7-9', 'Houses 10-12'], (p) => { const h = house(p); return h && Math.floor((h - 1) / 3); }),
      group('Hemisphere', ['Below the horizon', 'Above the horizon'], (p) => { const h = house(p); return h && (h > 6 ? 1 : 0); }), group('Side', ['East', 'West'], (p) => { const h = house(p); return h && (h >= 4 && h <= 9 ? 1 : 0); })] : []),
  ].map((g) => ({ ...g, rows: g.rows }));
}
/** The rules and weights of the "adjusted planetary dominance" (Godbout and Coron), as shown on page 87 of Mastro's guide. */
export const DOMINANCE = [
  ['Major aspect to the Moon', 8.3], ['Five or more major aspects', 8.2], ['Rules the Ascendant', 7.6], ['In the 12th house', 5.3], ['Rules the Descendant', 5.2], ['Major aspect to the Ascendant', 4.7], ['Within 5° of the middle of the 9th house', 1.9],
] as const;
/** Signs are tropical and houses Placidus: `shift` turns the longitudes given into tropical ones. */
export function dominance(pts: Point[], cusps: number[] | null, shift = 0) {
  const list = pts.filter((p) => (PLANETS10 as readonly string[]).includes(p.key)), asc = lonOf(pts, 'asc');
  const orb: [number, number][] = [[0, 10], [60, 6], [90, 8], [120, 8], [180, 10]], major = (a: number, b: number) => orb.some(([x, o]) => Math.abs(Math.abs(arc(a, b)) - x) <= o);
  const hits = (p: Point, k: PointKey) => { const q = lonOf(pts, k); return q !== undefined && k !== p.key && major(p.lon, q); }, rules = (k: PointKey, x: number) => asc !== undefined && MODERN_RULERS[signOf(asc + shift + x)] === k;
  const ninth = cusps && midpoint(cusps[8], cusps[9]), partners = [...list, ...pts.filter((q) => q.key === 'asc' || q.key === 'mc')];
  const rows = list.map((p) => {
    const marks = [hits(p, 'moon'), partners.filter((q) => q.key !== p.key && major(p.lon, q.lon)).length >= 5, rules(p.key, 0), !!cusps && houseIn(p.lon, cusps) === 12, rules(p.key, 180), hits(p, 'asc'), ninth !== null && Math.abs(arc(p.lon, ninth)) <= 5];
    return { key: p.key, marks, score: marks.reduce((t, m, i) => t + (m ? DOMINANCE[i][1] * 10 : 0), 0) / 10 };
  });
  const total = rows.reduce((t, r) => t + r.score, 0) || 1;
  return rows.map((r) => ({ ...r, share: r.score / total })).sort((a, b) => b.score - a.score);
}

// ---- Periods
export type Period = { lord: PointKey; start: number; end: number; sub: Period[] };
const DASHA: [PointKey, number][] = [['southNode', 7], ['venus', 20], ['sun', 6], ['moon', 10], ['mars', 7], ['node', 18], ['jupiter', 16], ['saturn', 19], ['mercury', 17]];
export const NAKSHATRAS = ['Ashvini', 'Bharani', 'Krittika', 'Rohini', 'Mrigashira', 'Ardra', 'Punarvasu', 'Pushya', 'Ashlesha', 'Magha', 'Purva Phalguni', 'Uttara Phalguni', 'Hasta', 'Chitra', 'Svati', 'Vishakha', 'Anuradha', 'Jyeshtha', 'Mula', 'Purva Ashadha', 'Uttara Ashadha', 'Shravana', 'Dhanishta', 'Shatabhisha', 'Purva Bhadrapada', 'Uttara Bhadrapada', 'Revati'];
export function nakshatra(sid: number) { const x = norm360(sid) / (360 / 27), i = Math.floor(x) % 27; return { i, name: NAKSHATRAS[i], pada: Math.floor((x - Math.floor(x)) * 4) + 1, lord: DASHA[i % 9][0], frac: x - Math.floor(x) }; }
/** Vimshottari periods from the sidereal Moon, three levels deep. */
export function vimshottari(moonSid: number, jd: number, year = 365.25): Period[] {
  const n = nakshatra(moonSid), first = n.i % 9;
  const split = (i: number, start: number, days: number, depth: number): Period => {
    const sub: Period[] = [];
    if (depth) for (let k = 0, t = start; k < 9; k++) { const d = (days * DASHA[(i + k) % 9][1]) / 120; sub.push(split((i + k) % 9, t, d, depth - 1)); t += d; }
    return { lord: DASHA[i][0], start, end: start + days, sub };
  };
  const out: Period[] = [];
  let t = jd - n.frac * DASHA[first][1] * year;
  for (let k = 0; k < 9; k++) { const i = (first + k) % 9, d = DASHA[i][1] * year; out.push(split(i, t, d, 2)); t += d; }
  return out;
}
const FIRDAR: Record<string, number> = { sun: 10, venus: 8, mercury: 13, moon: 9, saturn: 11, jupiter: 12, mars: 7, node: 3, southNode: 2 };
/** Firdar over 150 years. By night the nodes come last, or after Mars when `afterMars`. */
export function firdar(jd: number, day: boolean, afterMars = false, year = 365.2422): Period[] {
  const order = ['sun', 'venus', 'mercury', 'moon', 'saturn', 'jupiter', 'mars'] as PointKey[], from = day ? 0 : 3;
  const seq = Array.from({ length: 7 }, (_, i) => order[(from + i) % 7]);
  seq.splice(!day && afterMars ? 4 : 7, 0, 'node', 'southNode');
  let t = jd;
  return [...seq, ...seq].map((lord) => {
    const days = FIRDAR[lord] * year, start = t, i = order.indexOf(lord);
    t += days;
    return { lord, start, end: t, sub: i < 0 ? [] : order.map((_, k) => ({ lord: order[(i + k) % 7], start: start + (days * k) / 7, end: start + (days * (k + 1)) / 7, sub: [] })) };
  });
}

/** Navamsa sign of a sidereal longitude. */
export const navamsa = (sid: number) => Math.floor(norm360(sid) / (10 / 3)) % 12;
export const decanRuler = (sid: number) => RULERS[(signOf(sid) + 4 * Math.floor((norm360(sid) % 30) / 10)) % 12];
export const signNames = SIGNS;
