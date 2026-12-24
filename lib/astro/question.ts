/** Answers an event question by how many separate methods agree on a date. Server only. */
import { EXALTED, RULERS, debility, dignities, firdar, houseIn, signOf, vimshottari, type Period, type Trad } from './analysis';
import { ayan, computeChart, setZodiac, tropical } from './engine';
import { YEAR, directedArc, solarAge } from './forecast';
import { QUESTIONS, VEDIC_LAYERS, WEST_LAYERS, luck, midRanks, plateaus, type Answer, type Check, type QuestionKey, type Reading, type Reason, type Tone } from './questions';
import { lunations } from './sky';
import { BirthDataError } from './time';
import { BODIES, DEFAULT_SETTINGS, arc, norm360, pointLabel, signName, type Birth, type BodyKey, type ChartResult, type Place, type PointKey, type Settings } from './types';

const SEVEN: Trad[] = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn'];
const SLOW = ['jupiter', 'saturn', 'uranus', 'neptune', 'pluto'] as const, NATURE: Partial<Record<PointKey, Tone>> = { venus: 1, jupiter: 1, mars: -1, saturn: -1 };
const HARD = [[0, 'conjunct'], [90, 'square'], [180, 'opposite']] as const, MAJOR = [...HARD, [120, 'trine']] as const;
const ord = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n % 10 > 3 || Math.floor(n / 10) === 1 ? 0 : n % 10]}`;
/** Aspect from a moving to a fixed longitude, or null. */
const hit = (x: number, y: number, orb: number, set: readonly (readonly [number, string])[]) => { const d = Math.abs(arc(x, y)); return set.find(([a]) => Math.abs(d - a) <= orb) ?? null; };
const toneOf = (k: PointKey, angle: number): Tone => (angle === 120 ? 1 : angle === 0 ? NATURE[k] ?? 0 : -1);
const has = (l: Period[], jd: number) => l.find((p) => jd >= p.start && jd < p.end);

type Chart = { jd0: number; w: ChartResult; v: ChartResult; ws: Settings; vs: Settings; day: boolean; dasha: Period[]; firdar: Period[] };
function chartOf(birth: Birth, at: { lat: number; lon: number }, s: Settings, shift = 0): Chart {
  const bodies = [...SEVEN, 'uranus', 'neptune', 'pluto', 'node', 'southNode'] as BodyKey[], own = { ...s, bodies, forecast: DEFAULT_SETTINGS.forecast };
  // Shifting the manual offset moves the instant of birth without touching the clock reading.
  const base = computeChart(birth, { ...own, zodiac: 'tropical' }, at), off = base.time.offsetSeconds / 60 - shift;
  const b: Birth = shift ? { ...birth, timeMode: 'manual', offsetMinutes: off } : birth;
  const ws: Settings = { ...own, zodiac: 'tropical' }, vs: Settings = { ...own, zodiac: 'sidereal', ayanamsha: s.zodiac === 'sidereal' ? s.ayanamsha : 1 };
  const w = shift ? computeChart(b, ws, at) : base, v = computeChart(b, vs, at), jd0 = w.time.jdUt, sun = w.points.find((p) => p.key === 'sun')!;
  const day = norm360(sun.lon - w.asc!) >= 180;
  return { jd0, w, v, ws, vs, day, dasha: vimshottari(v.points.find((p) => p.key === 'moon')!.lon, jd0), firdar: firdar(jd0, day) };
}
const lonOf = (c: ChartResult, k: PointKey) => c.points.find((p) => p.key === k)!.lon;

/** Transits do not depend on the birth, so they are shared by all charts and questions. */
class Sky {
  private m = new Map<string, number>();
  constructor(private vs: Settings) {}
  lon(k: BodyKey, jd: number) { const id = `${k}${jd}`; let x = this.m.get(id); if (x === undefined) { x = tropical(jd, BODIES[k].id)?.lon ?? NaN; this.m.set(id, x); } return x; }
  /** Sidereal sign. */
  sign(k: BodyKey, jd: number) { const id = `s${k}${jd}`; let x = this.m.get(id); if (x === undefined) { setZodiac(this.vs); x = signOf(this.lon(k, jd) - ayan(jd, this.vs)); this.m.set(id, x); } return x; }
}
type Side = { names: string[]; at: (jd: number) => Reason[] };

function western(c: Chart, sky: Sky, q: QuestionKey): Side & { ruler: Trad; targets: { k: string; lon: number; key: PointKey | null }[] } {
  const { house, west } = QUESTIONS[q], cusp = c.w.cusps![house - 1], sign = signOf(cusp), ruler = RULERS[sign], asc = signOf(c.w.asc!), sig = west as readonly Trad[];
  const occupants = SEVEN.filter((k) => houseIn(lonOf(c.w, k), c.w.cusps!) === house), linked = new Set<PointKey>([ruler, ...sig, ...occupants]);
  const name = (k: PointKey) => (k === ruler ? `${pointLabel(k)}, ruler of the ${ord(house)}` : occupants.includes(k as Trad) ? `${pointLabel(k)}, in the ${ord(house)}` : pointLabel(k));
  const main = [{ k: `the ${ord(house)} cusp`, lon: cusp, key: null as PointKey | null }, { k: name(ruler), lon: lonOf(c.w, ruler), key: ruler as PointKey | null }];
  const targets = [...main, ...sig.filter((k) => k !== ruler).map((k) => ({ k: pointLabel(k), lon: lonOf(c.w, k), key: k as PointKey | null }))];
  const actors = [...new Set([ruler, ...sig])], angles = [['asc', c.w.asc!], ['mc', c.w.mc!]] as const;
  const at = (jd: number) => {
    const out: Reason[] = [], age = solarAge(c.jd0, jd).n, year = (((asc + age) % 12) + 12) % 12, lord = RULERS[year];
    if (year === sign) out.push({ layer: 0, tone: 0, text: `Year of ${signName(year)}, the sign of the ${ord(house)} cusp` });
    else if (lord === ruler) out.push({ layer: 0, tone: 0, text: `Lord of the year is ${name(lord)}` });
    const f = has(c.firdar, jd), g = f && has(f.sub, jd);
    // The long main period says little about a date on its own, so the sub-period must be linked.
    if (g && linked.has(g.lord)) out.push({ layer: 1, tone: 0, text: `Firdar of ${pointLabel(f!.lord)}, sub-period of ${name(g.lord)}` });
    const prog = c.jd0 + (jd - c.jd0) / YEAR;
    for (const k of ['sun', 'moon', 'mercury', 'venus', 'mars'] as const) for (const t of targets) {
      if (t.key === k) continue;
      const h = hit(sky.lon(k, prog), t.lon, k === 'moon' ? 1 : 0.5, MAJOR); if (h) out.push({ layer: 2, tone: toneOf(k, h[0]), text: `Progressed ${pointLabel(k)} ${h[1]} ${t.k}` });
    }
    const sa = directedArc('SA', c.jd0, jd, c.ws);
    for (const [a, lon] of angles) for (const k of actors) {
      const x = lonOf(c.w, k), u = hit(x + sa, lon, 0.5, HARD), v = hit(lon + sa, x, 0.5, HARD);
      if (u) out.push({ layer: 3, tone: toneOf(k, u[0]), text: `Directed ${name(k)} ${u[1]} the ${pointLabel(a)}` });
      if (v) out.push({ layer: 3, tone: toneOf(k, v[0]), text: `Directed ${pointLabel(a)} ${v[1]} ${name(k)}` });
    }
    for (const k of SLOW) for (const t of main) { const h = hit(sky.lon(k, jd), t.lon, 1, k === 'jupiter' ? MAJOR : HARD); if (h) out.push({ layer: 4, tone: toneOf(k, h[0]), text: `Transiting ${pointLabel(k)} ${h[1]} ${t.k}` }); }
    return out;
  };
  return { names: WEST_LAYERS, at, ruler, targets };
}

function vedic(c: Chart, sky: Sky, q: QuestionKey): Side & { lord: Trad; link: (k: PointKey) => string | null } {
  const { house, vedic: kar } = QUESTIONS[q], sign = (signOf(c.v.asc!) + house - 1) % 12, lord = RULERS[sign], kara = kar as readonly PointKey[];
  const nm = (k: PointKey) => (k === 'node' ? 'Rahu' : k === 'southNode' ? 'Ketu' : pointLabel(k));
  const link = (k: PointKey): string | null => (k === lord ? `${nm(k)}, lord of the ${ord(house)}` : signOf(lonOf(c.v, k)) === sign ? `${nm(k)}, in the ${ord(house)}` : kara.includes(k) ? `${nm(k)}, natural significator`
    // The nodes own no sign in this scheme and act for the lord of the sign they are in.
    : (k === 'node' || k === 'southNode') && RULERS[signOf(lonOf(c.v, k))] === lord ? `${nm(k)}, acting for the lord of the ${ord(house)}` : null);
  const tone = (k: PointKey): Tone => { if (!SEVEN.includes(k as Trad)) return 0; const x = lonOf(c.v, k), i = signOf(x); return RULERS[i] === k || EXALTED[i] === k ? 1 : EXALTED[(i + 6) % 12] === k ? -1 : 0; };
  const at = (jd: number) => {
    const out: Reason[] = [], m = has(c.dasha, jd), a = m && has(m.sub, jd), x = m && link(m.lord), y = a && link(a.lord);
    if (x) out.push({ layer: 0, tone: tone(m!.lord), text: `Mahadasha of ${x}` });
    if (y) out.push({ layer: 1, tone: tone(a!.lord), text: `Antardasha of ${y}` });
    for (const [layer, k, looks, t] of [[2, 'jupiter', [0, 4, 6, 8], 1], [3, 'saturn', [0, 2, 6, 9], 0]] as const) {
      const from = sky.sign(k, jd), n = (sign - from + 12) % 12;
      // The house only, not also its lord: with both, these transits hold for more than half of a life.
      if ((looks as readonly number[]).includes(n)) out.push({ layer, tone: t, text: `Transiting ${nm(k)} in ${signName(from)} ${n ? 'aspects' : 'is in'} the ${ord(house)}` });
    }
    return out;
  };
  return { names: VEDIC_LAYERS, at, lord, link };
}

/** State of the birth chart for a question. Shown for judgement; it does not change the ranking of dates. */
function condition(c: Chart, q: QuestionKey, kind: 'western' | 'vedic', ruler: Trad): Reading['condition'] {
  const { house, west, vedic: kar } = QUESTIONS[q], x = kind === 'western' ? c.w : c.v, asc = signOf(x.asc!), out: Reading['condition'] = [];
  const at = (k: PointKey) => (kind === 'western' ? houseIn(lonOf(x, k), x.cusps!) : ((signOf(lonOf(x, k)) - asc + 12) % 12) + 1);
  const about = [...new Set([ruler, ...((kind === 'western' ? west : kar) as readonly PointKey[]).filter((k) => SEVEN.includes(k as Trad))])] as Trad[];
  for (const k of about) {
    const lon = lonOf(x, k), d = dignities(lon, c.day), bad = debility(k, lon), who = k === ruler ? `${pointLabel(k)}, ruler of the ${ord(house)},` : pointLabel(k), h = at(k);
    if (d.domicile === k) out.push({ tone: 1, text: `${who} is in its own sign` }); else if (d.exaltation === k) out.push({ tone: 1, text: `${who} is exalted` });
    else if (bad && (kind === 'western' || bad === 'Fall')) out.push({ tone: -1, text: `${who} is in its ${bad.toLowerCase()}` });
    if (h === 6 || h === 8 || h === 12) out.push({ tone: -1, text: `${who} is in the ${ord(h)} house` }); else if (h % 3 === 1) out.push({ tone: 1, text: `${who} is in an angular house, the ${ord(h)}` });
    if (k !== 'sun' && Math.abs(arc(lon, lonOf(x, 'sun'))) < 8) out.push({ tone: -1, text: `${who} is within 8° of the Sun` });
  }
  for (const k of ['venus', 'jupiter', 'mars', 'saturn'] as const) if (at(k) === house) out.push({ tone: NATURE[k]!, text: `${pointLabel(k)} is in the ${ord(house)} house` });
  return out;
}

const maskOf = (r: Reason[]) => r.reduce((m, x) => m | (1 << x.layer), 0), bits = (m: number) => { let n = 0; for (; m; m &= m - 1) n++; return n; };
const STEP = 3, AGES = [18, 80] as const;
export type AskInput = { birth: Birth; relocate: Place | null; settings: Settings; question: QuestionKey; from: number; years: number; margin: number };

export function ask(o: AskInput): Answer {
  if (!o.birth.timeKnown) throw new BirthDataError('Event questions need a birth time');
  const at = o.relocate ?? o.birth, c = chartOf(o.birth, at, o.settings), sky = new Sky(c.vs), W = western(c, sky, o.question), V = vedic(c, sky, o.question);
  const variants = o.margin ? [-1, -0.5, 0.5, 1].map((k) => chartOf(o.birth, at, o.settings, k * o.margin)) : [], end = o.from + o.years * YEAR;
  const jd = Array.from({ length: Math.floor((end - o.from) / STEP) + 1 }, (_, i) => o.from + i * STEP), life = Array.from({ length: Math.floor(((AGES[1] - AGES[0]) * YEAR) / 12) }, (_, i) => c.jd0 + AGES[0] * YEAR + i * 12);
  const read = (side: Side, others: Side[], ruler: Trad, kind: 'western' | 'vedic', triggers: (a: number, b: number) => Reading['windows'][number]['triggers']): Reading => {
    const mask = jd.map((t) => maskOf(side.at(t))), n = mask.map(bits), all = life.map((t) => maskOf(side.at(t))), memo = new Map<number, number>();
    // How often at least these methods agree between the ages of 18 and 80.
    const share = (m: number) => { let x = memo.get(m); if (x === undefined) { x = all.filter((y) => (y & m) === m).length / all.length; memo.set(m, x); } return x; };
    const windows = plateaus(jd, n).map((p) => {
      let i = p.a; for (let k = p.a; k <= p.b; k++) if (n[k] === p.n && (n[i] !== p.n || share(mask[k]) < share(mask[i]))) i = k;
      // The middle of the run of dates with this combination.
      let z = i; while (z < p.b && mask[z + 1] === mask[i]) z++;
      const best = jd[Math.floor((i + z) / 2)], reasons = side.at(best);
      return { p, best, count: p.n, share: share(mask[i]), reasons };
    }).sort((a, b) => b.count - a.count || a.share - b.share || a.best - b.best).slice(0, 8).map(({ p, ...r }) => {
      const t = r.reasons.reduce((a, x) => a + x.tone, 0);
      return { ...r, from: jd[p.a], to: jd[p.b], tone: Math.sign(t), holds: others.filter((s) => bits(maskOf(s.at(r.best))) >= r.count).length, tried: others.length, triggers: triggers(jd[p.a], jd[p.b]) };
    });
    return { names: side.names, base: side.names.map((_, i) => share(1 << i)), condition: condition(c, o.question, kind, ruler), ruler: pointLabel(ruler), windows, strip: jd.flatMap((t, i) => (i === 0 || i === jd.length - 1 || n[i] !== n[i - 1] ? [{ jd: t, n: n[i] }] : [])) };
  };
  const moons = lunations(o.from, end, c.ws).filter((l) => l.phase === 0 || l.phase === 180);
  const wTrig = (a: number, b: number) => {
    const out = moons.filter((l) => l.jd >= a && l.jd <= b).flatMap((l) => { const t = W.targets.find((x) => hit(l.lon, x.lon, 2, [[0, ''], [180, '']])); return t ? [{ jd: l.jd, text: `${l.phase ? 'Full' : 'New'} Moon on the axis of ${t.k}` }] : []; });
    for (const t of W.targets.slice(0, 2)) for (const [ang, word] of [[0, 'conjunct'], [180, 'opposite']] as const) for (let x = a; x < b; x += 1) {
      const u = arc(t.lon + ang, sky.lon('mars', x)), v = arc(t.lon + ang, sky.lon('mars', x + 1)); if (Math.abs(u) < 5 && u * v <= 0 && u !== 0) out.push({ jd: x + Math.abs(u) / (Math.abs(u) + Math.abs(v)), text: `Mars ${word} ${t.k}` });
    }
    return out.sort((x, y) => x.jd - y.jd);
  };
  const vTrig = (a: number, b: number) => c.dasha.flatMap((m) => m.sub).filter((x) => x.end > a && x.start <= b).flatMap((x) => x.sub).filter((x) => x.end > a && x.start <= b && V.link(x.lord)).map((x) => ({ jd: Math.max(a, x.start), to: Math.min(b, x.end), text: `Pratyantar of ${V.link(x.lord)}` }));
  return {
    western: read(W, variants.map((x) => western(x, sky, o.question)), W.ruler, 'western', wTrig),
    vedic: read(V, variants.map((x) => vedic(x, sky, o.question)), V.lord, 'vedic', vTrig),
  };
}

export type PastEvent = { id: string; question: QuestionKey; jd: number };
/** Days of the control period on each side of an event, and the distance between control dates. */
const SPAN = 5 * YEAR, EVERY = 6;
export function check(birth: Birth, relocate: Place | null, settings: Settings, events: PastEvent[]): Check {
  if (!birth.timeKnown) throw new BirthDataError('The life event check needs a birth time');
  const c = chartOf(birth, relocate ?? birth, settings), sky = new Sky(c.vs), memo = new Map<string, number>();
  for (const e of events) if (e.jd <= c.jd0) throw new BirthDataError('An event cannot be before the birth');
  const side = (name: string, make: (q: QuestionKey) => Side) => {
    const sides = new Map<QuestionKey, Side>(), get = (q: QuestionKey) => { let s = sides.get(q); if (!s) sides.set(q, (s = make(q))); return s; }, pools: number[][] = [];
    const list = events.map((e) => {
      const s = get(e.question), reasons = s.at(e.jd), count = bits(maskOf(reasons)), lo = Math.max(1, Math.ceil((e.jd - SPAN - c.jd0) / EVERY)), hi = Math.floor((e.jd + SPAN - c.jd0) / EVERY);
      const v = Array.from({ length: hi - lo + 1 }, (_, i) => { const k = `${name}${e.question}${lo + i}`; let x = memo.get(k); if (x === undefined) { x = bits(maskOf(s.at(c.jd0 + (lo + i) * EVERY))); memo.set(k, x); } return x; });
      const r = midRanks([...v, count]); pools.push(r);
      return { id: e.id, count, mean: v.reduce((a, b) => a + b, 0) / v.length, rank: r.at(-1)!, reasons };
    });
    return { names: get(events[0]?.question ?? 'marriage').names, events: list, mean: list.length ? list.reduce((a, x) => a + x.rank, 0) / list.length : 0.5, luck: luck(list.map((x) => x.rank), pools) };
  };
  return { western: side('w', (q) => western(c, sky, q)), vedic: side('v', (q) => vedic(c, sky, q)) };
}
