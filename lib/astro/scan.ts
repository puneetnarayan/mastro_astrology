import { bodyId, computeChart, setZodiac, tropical, ayan } from './engine';
import { track } from './forecast';
import { step, type Unit } from './moment';
import { primaryDirections } from './primary';
import { bisect, findCrossing, ownStep, range, slope, stepped } from './search';
import { BirthDataError } from './time';
import type { CurveRun, Track } from './curves';
import { ASPECTS, BODIES, arc, norm360, type AspectKey, type Birth, type BodyKey, type ChartResult, type Moment, type Place, type PointKey, type Settings } from './types';

type Fn = (jd: number) => number | null;
/** Every time between two dates that `f` reaches one of the targets, and every turning point. */
export function sweep(f: Fn, targets: number[], from: number, end: number, step: number): { hits: { jd: number; i: number }[]; turns: { jd: number; retro: boolean }[] } {
  const hits: { jd: number; i: number }[] = [], turns: { jd: number; retro: boolean }[] = [], h = step / 500;
  let t = from, v = f(t), k = slope(f, t, h);
  while (v !== null && k !== null && t < end) {
    const u = Math.min(t + step, end), w = f(u), k2 = slope(f, u, h);
    if (w === null || k2 === null) break;
    const cuts = [t, u];
    if (k * k2 < 0) { const x = bisect((y) => slope(f, y, h) ?? 0, t, u); cuts.splice(1, 0, x); turns.push({ jd: x, retro: k2 < 0 }); }
    for (let c = 0; c + 1 < cuts.length; c++) {
      const [a, b] = [cuts[c], cuts[c + 1]], fa = c ? f(a)! : v, fb = c + 2 === cuts.length ? w : f(b)!;
      targets.forEach((target, i) => {
        const ga = arc(target, fa), gb = arc(target, fb);
        // A target met exactly on a boundary belongs to the segment that starts there.
        if (Math.abs(ga) < 90 && Math.abs(gb) < 90 && (ga === 0 || ga * gb < 0)) hits.push({ jd: ga === 0 ? a : bisect((x) => arc(target, f(x) ?? target), a, b), i });
      });
    }
    t = u; v = w; k = k2;
  }
  return { hits: hits.sort((a, b) => a.jd - b.jd), turns };
}

export type ScanMethod = 'TR' | 'SP' | 'SA' | 'TP' | 'PF' | 'SD' | 'PD';
export type ScanOptions = { methods: ScanMethod[]; points: BodyKey[]; angles: boolean; natal: PointKey[]; aspects: AspectKey[]; signs: boolean; houses: boolean; stations: boolean; months: number };
export type ScanRow = { jd: number; method: ScanMethod; kind: 'aspect' | 'sign' | 'house' | 'station'; key: PointKey; aspect?: AspectKey; natal?: PointKey; into?: number; retro: boolean };
export type ScanResult = { rows: ScanRow[]; notes: string[] };
export const MAX_ROWS = 4000;

export function scan(birth: Birth, relocate: Place | null, from: Moment, o: ScanOptions, s: Settings): ScanResult {
  const at = relocate ?? birth, natal = computeChart(birth, s, at), jd0 = natal.time.jdUt, end = step(from, 'month', o.months).jd, notes: string[] = [];
  let rows: ScanRow[] = [];
  const lines: { m: ScanMethod; key: PointKey; f: Fn; targets: number[]; signs: number; step: number; start: number }[] = [];
  const nat = natal.points.filter((p) => o.natal.includes(p.key)), goals = nat.flatMap((p) => o.aspects.flatMap((aspect) => { const a = ASPECTS[aspect].angle; return [...new Set([norm360(p.lon + a), norm360(p.lon - a)])].map((lon) => ({ lon, aspect, natal: p.key })); }));
  for (const m of o.methods) {
    if (m === 'PD') {
      if (!birth.timeKnown) { notes.push('PD was left out: primary directions need a birth time.'); continue; }
      const main = o.aspects.filter((a) => ASPECTS[a].angle % 60 === 0 || a === 'square');
      if (main.length) for (const r of primaryDirections(birth, relocate, { method: 'semiarc', plane: 'zodiaco', key: 'naibod', converse: false, significators: 'angles', aspects: main, maxAge: 130 }, s))
        if (r.jd >= from.jd && r.jd < end && o.points.includes(r.promissor as BodyKey) && o.natal.includes(r.significator)) rows.push({ jd: r.jd, method: m, kind: 'aspect', key: r.promissor, aspect: r.aspect, natal: r.significator, retro: false });
      continue;
    }
    try { stepped(m, s); } catch (e) { notes.push(`${m} was left out: ${(e as Error).message}`); continue; }
    const start = m === 'TR' ? from.jd : Math.max(from.jd, jd0);
    if (start >= end) { notes.push(`${m} was left out: the period is before birth.`); continue; }
    const keys: PointKey[] = [...o.points, ...(o.angles && m !== 'TR' && birth.timeKnown ? (['asc', 'mc'] as const) : [])];
    // Signs and houses only for the methods that Mastro lists.
    const moves = m === 'TR' || m === 'SP';
    for (const key of keys) {
      const f = track(m, key, birth, at, s);
      if (!f) continue;
      const signs = moves && o.signs ? Array.from({ length: 12 }, (_, i) => i * 30) : [], cusps = moves && o.houses ? natal.cusps ?? [] : [];
      lines.push({ m, key, f, targets: [...goals.map((g) => g.lon), ...signs, ...cusps], signs: signs.length, step: range(m, key, jd0, start, 1, s).step, start });
    }
  }
  // A year at a time, so that a long scan can stop when it has enough results.
  for (let a = from.jd; a < end; a += 365) {
    const b = Math.min(a + 365, end);
    for (const l of lines) {
      const lo = Math.max(a, l.start), n = goals.length;
      if (lo >= b) continue;
      const { hits, turns } = sweep(l.f, l.targets, lo, b, l.step), h = l.step / 500;
      for (const x of hits) {
        const g = goals[x.i], back = (slope(l.f, x.jd, h) ?? 0) < 0, j = x.i - n, row = { jd: x.jd, method: l.m, key: l.key, retro: back };
        if (g) rows.push({ ...row, kind: 'aspect', aspect: g.aspect, natal: g.natal });
        else if (j < l.signs) rows.push({ ...row, kind: 'sign', into: (j + (back ? 11 : 0)) % 12 });
        else rows.push({ ...row, kind: 'house', into: ((j - l.signs + (back ? 11 : 0)) % 12) + 1 });
      }
      // The nodes and the Black Moon wobble or never turn, so they have no stations of interest.
      if ((l.m === 'TR' || l.m === 'SP') && o.stations && l.key in BODIES && !/ode$|^lilith$/.test(l.key)) for (const x of turns) rows.push({ jd: x.jd, method: l.m, kind: 'station', key: l.key, retro: x.retro });
    }
    if (rows.length > MAX_ROWS) {
      rows = rows.filter((r) => r.jd < b).sort((x, y) => x.jd - y.jd).slice(0, MAX_ROWS);
      notes.push(`The scan stopped at ${MAX_ROWS} results, before the end of the period. Choose a shorter period or fewer points.`);
      break;
    }
  }
  if (o.houses && !natal.cusps) notes.push('House ingresses were left out: houses need a birth time.');
  return { rows: rows.sort((a, b) => a.jd - b.jd), notes };
}

export type TimelineEvent = { jd: number; kind: 'entry' | 'exact' | 'exit' | 'retro' | 'direct'; off: number };
export type Timeline = { events: TimelineEvent[]; now: number | null; orb: number; curve: { jd: number; off: number }[] };
/** Longest time outside the orb within one retrograde loop, in days. */
const loop = (k: BodyKey) => (k === 'sun' || k === 'moon' ? 1 : k === 'mercury' ? 60 : k === 'venus' ? 120 : k === 'mars' ? 220 : /ode$|lilith/.test(k) ? 40 : 330);

/** The whole passage of a transiting planet over an aspect to a natal point: entries, exact dates, exits and stations around the chosen date. */
export function timeline(birth: Birth, relocate: Place | null, when: Moment, key: BodyKey, aspect: AspectKey, natal: PointKey, orb: number, s: Settings): Timeline {
  const f = track('TR', key, birth, relocate ?? birth, s)!, p = computeChart(birth, s, relocate ?? birth).points.find((x) => x.key === natal), x = f(when.jd);
  if (!p) throw new BirthDataError('That natal point is not shown in this chart');
  if (x === null) throw new BirthDataError('This planet cannot be calculated for this date');
  setZodiac(s);
  const a = ASPECTS[aspect].angle, sides = [norm360(p.lon + a), norm360(p.lon - a)], near = sides.sort((u, v) => Math.abs(arc(x, u)) - Math.abs(arc(x, v)))[0], st = ownStep(key, s);
  let anchor = when.jd, target = near;
  if (Math.abs(arc(near, x)) > orb) {
    // Not within orb now: take the passage whose exact date is closest.
    const next = [1, -1].map((d) => findCrossing(f, sides, when.jd, d as 1 | -1, st, when.jd + d * 300 * 365.25)).filter((h) => h !== null).sort((u, v) => Math.abs(u.jd - when.jd) - Math.abs(v.jd - when.jd))[0];
    if (!next) throw new BirthDataError('No exact date was found in the period searched');
    anchor = next.jd; target = next.target;
  }
  const off = (jd: number) => arc(target, f(jd) ?? target), gap = loop(key), inside = (jd: number) => Math.abs(off(jd)) <= orb;
  // Widen the window on each side until the planet has been out of orb for longer than a loop.
  const edge = (d: 1 | -1) => { let t = anchor, out = 0; const by = Math.min(st, gap / 4); while (out <= gap && Math.abs(t - anchor) < 60 * 365.25) { t += d * by; out = inside(t) ? 0 : out + by; } return t; };
  const from = edge(-1), end = edge(1), { hits, turns } = sweep(f, [target, norm360(target + orb), norm360(target - orb)], from, end, st), eps = 1e-4;
  const events: TimelineEvent[] = hits.map((h) => ({ jd: h.jd, off: off(h.jd), kind: h.i === 0 ? 'exact' : Math.abs(off(h.jd + eps)) < Math.abs(off(h.jd - eps)) ? 'entry' : 'exit' }));
  const lo = Math.min(...events.map((e) => e.jd)), hi = Math.max(...events.map((e) => e.jd));
  if (!/ode$|lilith/.test(key)) for (const t of turns) if (t.jd > lo && t.jd < hi) events.push({ jd: t.jd, off: off(t.jd), kind: t.retro ? 'retro' : 'direct' });
  events.sort((u, v) => u.jd - v.jd);
  const pad = (hi - lo) * 0.04, n = 160, curve = Array.from({ length: n + 1 }, (_, i) => { const jd = lo - pad + ((hi - lo + 2 * pad) * i) / n; return { jd, off: off(jd) }; });
  return { events, now: when.jd >= lo - pad && when.jd <= hi + pad ? when.jd : null, orb, curve };
}

/** Positions of the transiting bodies at regular dates. */
export function transitTrack(from: Moment, unit: Unit, every: number, count: number, keys: BodyKey[], s: Settings): Track {
  setZodiac(s);
  const jd = Array.from({ length: count }, (_, i) => step(from, unit, i * every).jd), ids = keys.map((k) => [bodyId(k, s), k === 'southNode' ? 180 : 0]);
  return { keys, jd, lon: jd.map((t) => { const y = ayan(t, s); return ids.map(([id, add]) => { const r = tropical(t, id); return r && Math.round(norm360(r.lon + add - y) * 1e5) / 1e5; }); }) };
}
export const curveData = (r: CurveRun): { natal: ChartResult; track: Track } => {
  const natal = computeChart(r.birth, r.settings, r.relocate ?? r.birth);
  return { natal, track: transitTrack(r.from, r.unit, r.every, r.count, r.settings.bodies.filter((k) => k !== 'southNode' && (r.moon || k !== 'moon')), r.settings) };
};
