'use client';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as X from '@/lib/astro/analysis';
import { api } from '@/lib/client';
import { dms, fmtDate } from '@/lib/format';
import { UNITS, jdFromLocal, localOf, type Unit } from '@/lib/astro/moment';
import type { DayData, Eclipse, EphemerisRow, Extra, Lunation, NodeRow, Star } from '@/lib/astro/sky';
import { civilDate, julianDay } from '@/lib/astro/time';
import { BODIES, arc, norm360, pointLabel, signName, type Birth, type BodyKey, type ChartResult, type Method, type Moment, type Place, type Point, type PointKey, type RingResult, type Settings } from '@/lib/astro/types';
import { Dial, Trees, VedicChart } from './Diagrams';
import { whenText, zoneText } from './ForecastBar';
import { Glyph } from './Glyph';
import { AskEvent, LifeCheck } from './QuestionTools';
import { Aspectarium, AspectScan, Curves, MidpointScan } from './SearchTools';
import { Interpret, PhraseEditor } from './InterpretTools';
import { Name, Pos } from './Tables';
import { Load, N, Num, Sel, Table, need, useKept } from './ToolParts';
import { Wheel } from './Wheel';

export const TOOLS = {
  'Chart analysis': { midpoints: 'Midpoints', trees: 'Midpoint trees', dial: '90° dial', harmonics: 'Harmonics', patterns: 'Planetary patterns', derived: 'Derived houses', balance: 'Elements and houses', dominance: 'Planetary dominance' },
  'Traditional and Vedic': { dignities: 'Dignities and Almutens', lots: 'Lots', firdar: 'Firdar', dasha: 'Dasha', vedic: 'Vedic chart' },
  Positions: { declinations: 'Declinations', planes: 'Planes, speed, distance', stars: 'Fixed stars', nodes: 'Planetary nodes', uranian: 'Uranian planets', day: 'Day and hours' },
  Calendar: { lunations: 'Lunations', eclipses: 'Eclipses', ephemeris: 'Ephemeris', dates: 'Date conversion' },
  'Search and curves': { aspectarium: 'Dynamic aspectarium', scan: 'Aspect scan', midscan: 'Transiting midpoints', curves: 'Forecast curves' },
  'Event questions': { question: 'Ask about an event', life: 'Life event check' },
  Interpretation: { interpret: 'Keywords and synthesis', phrases: 'Phrase editor' },
} as const;
/** The version that brought each group; the others came with v3.0. */
const SINCE: Record<string, number> = { 'Search and curves': 4, 'Event questions': 5, Interpretation: 5 };
const groups = (level: number) => Object.entries(TOOLS).filter(([g]) => (SINCE[g] ?? 3) <= level);
export const hasTool = (level: number, t: ToolKey) => groups(level).some(([, l]) => t in l);
type K<T> = T extends unknown ? keyof T : never;
export type ToolKey = K<(typeof TOOLS)[keyof typeof TOOLS]>;
/** A chart to analyse. `at` is missing for wheels that are not a moment in the sky, such as solar arc. */
export type Source = { label: string; points: Point[]; cusps: number[] | null; at: Moment | null };
type Props = { sources: Source[]; natal: ChartResult; s: Settings; dark: boolean; when: Moment; tool: ToolKey; setTool: (t: ToolKey) => void; level: number; onGo: (jd: number, m?: Method) => void;
  set: (p: Partial<Settings>) => void; birth: Birth; relocate: Place | null; rings: RingResult[]; chartId: string | null; name: string };
export type V = Omit<Props, 'sources' | 'tool' | 'setTool' | 'level'> & { src: Source; first: Source };

const NO_TIME = 'This needs a birth time.', NO_SKY = 'This wheel is not a moment in the sky. Choose the natal chart or a transit, progression, return or synastry wheel.';
function useTool<T>(at: Moment | null, s: Settings, tool: object): { data: T | null; error: string } {
  const [r, setR] = useState<{ key: string; data: T | null; error: string }>({ key: '', data: null, error: '' }), key = JSON.stringify({ at, settings: s, tool });
  useEffect(() => {
    const p = JSON.parse(key) as { at: Moment | null };
    if (!p.at) return;
    const c = new AbortController();
    api<T>('/api/tools', 'POST', p, c.signal).then((data) => setR({ key, data, error: '' })).catch((e) => { if (e.name !== 'AbortError') setR({ key, data: null, error: e.message }); });
    return () => c.abort();
  }, [key]);
  return r.key === key || (r.data && !r.error && JSON.stringify(tool) === JSON.stringify(JSON.parse(r.key).tool)) ? r : { data: null, error: '' };
}
const sid = (s: Settings, d: DayData, lon: number) => norm360(s.zodiac === 'sidereal' ? lon : lon - d.ayanamsha);
const clone = (c: ChartResult, src: Source): ChartResult => ({ ...c, points: src.points, cusps: src.cusps, asc: src.points.find((p) => p.key === 'asc')?.lon ?? null, mc: src.points.find((p) => p.key === 'mc')?.lon ?? null });

function Midpoints({ src, first, tree }: V & { tree?: boolean }) {
  const [mod, setMod] = useState('45'), [orb, setOrb] = useState(tree ? 1.5 : 1), [pt, setPt] = useState('all'), [sort, setSort] = useState<'orb' | 'lon' | 'with'>('orb'), [cross, setCross] = useState(false);
  const from = cross ? first : src, main = (l: Point[]) => l.filter((p) => p.key !== 'southNode' && p.key !== 'vertex');
  const hits = X.midpointHits(main(from.points), cross ? main(src.points) : main(from.points), Number(mod), orb).filter((h) => tree || pt === 'all' || h.with === pt || h.a === pt || h.b === pt);
  if (sort !== 'orb') hits.sort((a, b) => (sort === 'lon' ? a.lon - b.lon : pointLabel(a.with).localeCompare(pointLabel(b.with)) || a.orb - b.orb));
  return <>
    <div className="fields"><Sel label="Aspects" value={mod} set={setMod} options={[['360', 'Conjunction only'], ['180', '0° and 180°'], ['90', 'Multiples of 90°'], ['45', 'Multiples of 45°'], ...(tree ? [] : [['22.5', 'Multiples of 22.5°'] as const])]} /><Num label="Orb (°)" value={orb} set={setOrb} min={0.1} max={5} step={0.1} />
      {!tree && <><Sel label="Point" value={pt} set={setPt} options={[['all', 'All'], ...main(src.points).map((p) => [p.key, pointLabel(p.key)] as const)]} /><Sel label="Sort by" value={sort} set={(v) => setSort(v as typeof sort)} options={[['orb', 'Orb'], ['lon', 'Position'], ['with', 'Point']]} /></>}</div>
    {src !== first && <label className="chk"><input type="checkbox" checked={cross} onChange={(e) => setCross(e.target.checked)} />Natal midpoints touched by {src.label}</label>}
    {tree ? <Trees points={main(cross ? src.points : from.points)} hits={hits} /> : <Table head={['Midpoint', 'Position', 'Point', 'Angle', 'Orb', 'Motion']} rows={hits.map((h) => [<span className="nm"><Name k={h.a} />/<Name k={h.b} /></span>, <Pos lon={h.lon} />, <Name k={h.with} />, <N>{h.angle}°</N>, <N>{dms(h.orb)}</N>, h.applying === null ? '–' : h.applying ? 'Applying' : 'Separating'])} />}
  </>;
}
function DialTool({ src, first }: V) {
  const [orb, setOrb] = useState(1), main = (l: Point[]) => l.filter((p) => p.key !== 'southNode' && p.key !== 'vertex');
  return <><div className="fields"><Num label="Orb (°)" value={orb} set={setOrb} min={0.1} max={5} step={0.1} /></div><Dial inner={main(first.points)} outer={src === first ? null : main(src.points)} orb={orb} /></>;
}
function Harmonics({ src, natal, s, dark }: V) {
  const [n, setN] = useState(5), [only, setOnly] = useState('all'), [orb, setOrb] = useState(1);
  const c = useMemo(() => X.harmonicChart(clone(natal, src), n, s), [natal, src, n, s]);
  const pts = src.points.filter((p) => p.key !== 'southNode' && p.key !== 'vertex');
  const rows = pts.flatMap((p, i) => pts.slice(i + 1).map((q) => { const angle = Math.abs(arc(p.lon, q.lon)); return { p, q, angle, h: X.simplestHarmonic(angle, orb) }; })).filter((r) => (only === 'all' ? r.h : String(r.h?.n) === only));
  return <>
    <div className="fields"><Num label="Harmonic chart" value={n} set={setN} min={1} max={360} /><Sel label="Angles: harmonic" value={only} set={setOnly} options={[['all', 'All, 1 to 12'], ...Array.from({ length: 12 }, (_, i) => [String(i + 1), `H${i + 1}`] as const)]} /><Num label="Orb (°)" value={orb} set={setOrb} min={0.1} max={3} step={0.1} /></div>
    <div className="two"><div><h3>Harmonic {n} chart</h3><Wheel chart={c} settings={{ ...s, showAspects: true }} dark={dark} /></div>
      <div><h3>Simplest harmonic of each angle ({rows.length})</h3><Table head={['Points', 'Angle', 'Harmonic', 'Off by']} rows={rows.map((r) => [<span className="nm"><Name k={r.p.key} />–<Name k={r.q.key} /></span>, <N>{dms(r.angle)}</N>, r.h && `H${r.h.n} (${r.h.k}/${r.h.n})`, <N>{r.h && dms(r.h.off, true)}</N>])} /></div></div>
  </>;
}
function Patterns({ src, natal, s, dark }: V) {
  const [major, setMajor] = useState(7), [minor, setMinor] = useState(3), [st, setSt] = useState(8), [on, setOn] = useState<number[]>([0]);
  const l = useMemo(() => X.patterns(src.points, { major, minor, stellium: st }), [src, major, minor, st]), shown = on.filter((i) => i < l.length);
  const c = { ...clone(natal, src), aspects: shown.flatMap((i) => l[i].aspects) };
  return <>
    <div className="fields"><Num label="Orb, main aspects (°)" value={major} set={setMajor} min={1} max={12} step={0.5} /><Num label="Orb, quincunx (°)" value={minor} set={setMinor} min={0.5} max={6} step={0.5} /><Num label="Stellium within (°)" value={st} set={setSt} min={2} max={30} /></div>
    {!l.length ? need('No patterns within these orbs.') : <div className="two"><Wheel chart={c} settings={{ ...s, showAspects: true }} dark={dark} />
      <div><Table head={['Show', 'Pattern', 'Points', 'Widest orb']} on={(i) => shown.includes(i)} rows={l.map((p, i) => [<input type="checkbox" aria-label={`Show ${p.name} ${i + 1}`} checked={shown.includes(i)} onChange={(e) => setOn(e.target.checked ? [...shown, i] : shown.filter((x) => x !== i))} />, <button className="link" onClick={() => setOn([i])}>{p.name}</button>, <span className="nm wrapnm">{p.points.map((k) => <Name key={k} k={k} />)}</span>, <N>{p.orb.toFixed(2)}°</N>])} /></div></div>}
  </>;
}
function Derived({ src, natal, s, dark }: V) {
  const [h, setH] = useState(7);
  if (!src.cusps) return need(NO_TIME);
  const base = clone(natal, src), c = X.deriveHouses(base, h), from = (x: number) => X.houseIn(x + 1e-6, src.cusps!);
  return <><div className="fields"><Sel label="House counted as the first" value={String(h)} set={(v) => setH(+v)} options={Array.from({ length: 12 }, (_, i) => [String(i + 1), `House ${i + 1}`] as const)} /></div>
    <p>Derived Ascendant: natal house {from(c.asc!)}. Derived Midheaven: natal house {from(c.mc!)}.</p>
    <div className="two"><Wheel chart={c} settings={s} dark={dark} /><Table head={['Point', 'Longitude', 'Natal house', 'Derived house']} rows={src.points.map((p, i) => [<Name k={p.key} />, <Pos lon={p.lon} />, X.houseIn(p.lon, src.cusps!), c.points[i].house])} /></div></>;
}
const Glyphs = ({ l }: { l: PointKey[] }) => <span className="nm">{l.map((k) => <Glyph key={k} k={k} size={17} title={pointLabel(k)} />)}</span>;
function Balance({ src }: V) {
  const g = X.balance(src.points, src.cusps);
  return <><p className="hint">Weights: Sun, Moon and Ascendant 3; Mercury, Venus, Mars and Midheaven 2; Jupiter to Pluto 1. House groups count planets only.</p>
    <div className="cards">{g.map((x) => { const max = Math.max(1, ...x.rows.map((r) => r.score)); return <div key={x.title}><h3>{x.title}</h3><Table head={['', 'Points', 'Score']} rows={x.rows.map((r) => [r.name, <Glyphs l={r.points} />, <span className="meter"><i style={{ width: `${(r.score / max) * 60}px` }} /><N>{r.score}</N></span>])} /></div>; })}</div></>;
}
function Dominance({ src, s }: V) {
  const day = useTool<DayData>(src.at, s, { kind: 'day' }), sidereal = s.zodiac === 'sidereal';
  if (src.at && !day.data) return <Load error={day.error} />;
  if (sidereal && !day.data) return need(NO_SKY);
  const rows = X.dominance(src.points, src.cusps ? day.data?.placidus ?? src.cusps : null, sidereal ? day.data!.ayanamsha : 0);
  return <><p className="hint">The rules and weights are those shown in Mastro's guide (adjusted planetary dominance, by Godbout and Coron). They always use tropical signs, modern rulers and Placidus houses.</p>
    <Table head={['Rule', 'Weight', ...rows.map((r) => <Glyph key={r.key} k={r.key} size={17} title={pointLabel(r.key)} />)]} rows={[...X.DOMINANCE.map(([label, w], i) => [label, <N>{w}</N>, ...rows.map((r) => (r.marks[i] ? '✓' : ''))]), [<b>Score</b>, '', ...rows.map((r) => <b><N>{r.score}</N></b>)], [<b>Share</b>, '', ...rows.map((r) => <N>{Math.round(r.share * 100)}%</N>)]]} />
    {!src.cusps && <p className="note">Without a birth time, rules that use angles and houses are not counted.</p>}</>;
}
type DayProps = V & { d: DayData };
const D = ({ render, ...p }: V & { render: (p: DayProps) => ReactNode }) => { const r = useTool<DayData>(p.src.at, p.s, { kind: 'day' }); return !p.src.at ? need(NO_SKY) : r.data ? <>{render({ ...p, d: r.data })}</> : <Load error={r.error} />; };
const local = (at: Moment, jd: number | null) => (jd === null ? '–' : whenText({ ...at, jd }));

function Dignities({ src, d }: DayProps) {
  const day = d.day, l = src.points.filter((p) => (X.TRADITIONAL as readonly string[]).includes(p.key)), cap = Object.keys(X.DIGNITY) as X.Dignity[];
  const [o, setO] = useKept('almuten', () => ({ terms: 'egyptian' as keyof typeof X.TERMS, allTriplicity: false, mc: false, accidental: false })), a = src.cusps && X.almuten(src.points, src.cusps, day, d.syzygy.lon, d.dayRuler, d.hourRuler, o);
  const Chk = ({ k, label }: { k: 'allTriplicity' | 'mc' | 'accidental'; label: string }) => <label className="chk"><input type="checkbox" checked={o[k]} onChange={(e) => setO({ ...o, [k]: e.target.checked })} />{label}</label>;
  return <><div className="bar"><label className="inline">Terms <select value={o.terms} onChange={(e) => setO({ ...o, terms: e.target.value as keyof typeof X.TERMS })}><option value="egyptian">Egyptian</option><option value="ptolemaic">Ptolemy</option></select></label><Chk k="allTriplicity" label="All three triplicity rulers" /><Chk k="mc" label="Count the Midheaven" /><Chk k="accidental" label="Add house, day and hour points" /></div>
    <h3>Essential dignities ({day ? 'day' : 'night'} chart)</h3>
    <Table head={['Planet', 'Position', 'Domicile 5', 'Exaltation 4', 'Triplicity 3', 'Term 2', 'Face 1', 'Own score', 'Debility']} rows={l.map((p) => { const g = X.dignities(p.lon, day, o), own = X.placePoints(p.lon, day, o)[p.key as X.Trad]; return [<Name k={p.key} />, <Pos lon={p.lon} />, ...cap.map((k) => g[k] ? <span className={g[k] === p.key ? 'hit' : ''}><Name k={g[k]!} /></span> : '–'), <N>{own}</N>, X.debility(p.key as X.Trad, p.lon) ?? (own ? '' : 'Peregrine')]; })} />
    <h3>Almuten of the chart</h3>{!a ? need(NO_TIME) : <>
      <p>Strongest planet: <b>{pointLabel(a.scores[0].key)}</b>{a.scores[1].total === a.scores[0].total && `, equal with ${pointLabel(a.scores[1].key)}`}.</p>
      <div className="two"><Table head={['Planet', 'Dignities', ...(o.accidental ? ['House', 'Day and hour', 'Total'] : [])]} rows={a.scores.map((r) => [<Name k={r.key} />, <N>{r.essential}</N>, ...(o.accidental ? [<N>{r.house}</N>, <N>{r.time}</N>, <b><N>{r.total}</N></b>] : [])])} />
        <Table head={['Place', 'Position', ...X.CHALDEAN.map((k) => <Glyph key={k} k={k} title={pointLabel(k)} />), 'Strongest']} rows={a.rows.map((r) => { const m = Math.max(...Object.values(r.points)); return [r.label, <Pos lon={r.lon} />, ...X.CHALDEAN.map((k) => (r.points[k] ? <N>{r.points[k]}</N> : '')), X.CHALDEAN.filter((k) => r.points[k] === m).map((k) => pointLabel(k)).join(', ')]; })} /></div></>}
    <p className="hint">By default the Almuten counts essential dignities at five places, as Mastro does. The house, day and hour points follow the method usually credited to Ibn Ezra. Triplicity rulers are those of Dorotheus; the other lists that Mastro offers (Morin, Schöner, Ptolemy) are not included.</p></>;
}
function Lots({ src, d, first: _f }: DayProps) {
  const [a, setA] = useState<string>('asc'), [b, setB] = useState<string>('jupiter'), [c, setC] = useState<string>('sun');
  if (!src.cusps) return need(NO_TIME);
  const rows = X.lots(src.points, d.day), o = src.points.map((p) => [p.key, pointLabel(p.key)] as const), at = (k: string) => src.points.find((p) => p.key === k)?.lon ?? 0, own = norm360(at(a) + at(b) - at(c));
  const row = (label: string, formula: string, lon: number) => [label, formula, <Pos lon={lon} />, X.houseIn(lon, src.cusps!), <Name k={X.RULERS[X.signOf(lon)]} />];
  return <><p>{d.day ? 'Day' : 'Night'} formulas are used.</p><Table head={['Lot', 'Formula', 'Position', 'House', 'Ruler']} rows={rows.map((r) => row(r.label, r.formula, r.lon))} />
    <h3>Your own lot</h3><div className="fields"><Sel label="From" value={a} set={setA} options={o} /><Sel label="plus" value={b} set={setB} options={o} /><Sel label="minus" value={c} set={setC} options={o} /></div><Table narrow head={['Lot', 'Formula', 'Position', 'House', 'Ruler']} rows={[row('Your lot', `${pointLabel(a as PointKey)} + ${pointLabel(b as PointKey)} - ${pointLabel(c as PointKey)}`, own)]} />
    <p className="hint">The first seven are the Hermetic lots as given by Paulus of Alexandria. Other authors use other formulas for some of them.</p></>;
}
function PeriodTable({ list, now, at, onGo, depth }: { list: X.Period[]; now: number; at: Moment; onGo: (jd: number) => void; depth: string[] }) {
  const inside = (p: X.Period) => p.start <= now && now < p.end, [open, setOpen] = useState<number | null>(null);
  const cur = list.findIndex(inside), sel = open ?? (cur >= 0 ? cur : 0), path: X.Period[] = [];
  for (let l = list, p = l.find(inside); p; l = p.sub, p = l.find(inside)) path.push(p);
  const d = (jd: number) => whenText({ ...at, jd }).slice(0, -9), age = (jd: number) => ((jd - at.jd) / 365.2422).toFixed(1);
  const cells = (p: X.Period) => [<Name k={p.lord} />, <button className="link n" onClick={() => onGo(p.start)}>{d(p.start)}</button>, <N>{d(p.end)}</N>, <N>{age(Math.max(p.start, at.jd))}</N>];
  return <><p>On {d(now)}: {path.length ? path.map((p, i) => <span key={i}>{i > 0 && ' › '}<b>{pointLabel(p.lord)}</b> <small>({depth[i]})</small></span>) : 'outside the periods shown'}.</p>
    <div className="two"><Table head={['Main period', 'From', 'To', 'Age', '']} on={(i) => i === cur} rows={list.map((p, i) => [...cells(p), p.sub.length ? <button className="btn small" aria-pressed={sel === i} onClick={() => setOpen(i)}>Open</button> : ''])} />
      <div><h3>{pointLabel(list[sel].lord)}: sub-periods</h3>{list[sel].sub.length ? <Table head={['Period', 'From', 'To', 'Age']} on={(i) => inside(list[sel].sub[i])} rows={list[sel].sub.map(cells)} /> : <p className="hint">The nodes have no sub-periods.</p>}
        {path[1]?.sub.length > 0 && <><h3>Now: {pointLabel(path[0].lord)}, {pointLabel(path[1].lord)}</h3><Table head={['Third level', 'From', 'To', 'Age']} on={(i) => inside(path[1].sub[i])} rows={path[1].sub.map(cells)} /></>}</div></div></>;
}
function Firdar({ first, d, when, onGo }: DayProps) {
  const [after, setAfter] = useState(false);
  if (!first.cusps) return need(NO_TIME);
  return <><p>{d.day ? 'Day birth: the periods start with the Sun.' : 'Night birth: the periods start with the Moon.'}</p>{!d.day && <label className="chk"><input type="checkbox" checked={after} onChange={(e) => setAfter(e.target.checked)} />Nodes after Mars instead of at the end (authors differ)</label>}
    <PeriodTable list={X.firdar(first.at!.jd, d.day, after)} now={when.jd} at={first.at!} onGo={onGo} depth={['main', 'sub']} /></>;
}
function Dasha({ first, d, s, when, onGo }: DayProps) {
  const [year, setYear] = useState('365.25'), moon = first.points.find((p) => p.key === 'moon');
  if (!moon) return need('The Moon must be shown. Turn it on in Preferences.');
  const m = sid(s, d, moon.lon), n = X.nakshatra(m);
  return <><p>Vimshottari. Sidereal Moon <Pos lon={m} />, {n.name}, pada {n.pada}, ruled by {pointLabel(n.lord)}.{s.zodiac === 'tropical' && ' Lahiri ayanamsha is used because the chart is tropical.'}</p>
    <div className="fields"><Sel label="Length of a year" value={year} set={setYear} options={[['365.25', '365.25 days'], ['365.2422', '365.2422 days (tropical)'], ['360', '360 days']]} /></div>
    {!first.cusps && <p className="note">Birth time unknown: the Moon is for noon, so these dates can be wrong by years.</p>}
    <PeriodTable list={X.vimshottari(m, first.at!.jd, Number(year))} now={when.jd} at={first.at!} onGo={onGo} depth={['main', 'sub', 'third level']} /></>;
}
function Vedic({ src, d, s }: DayProps) {
  const [style, setStyle] = useState<'south' | 'north'>('south');
  const pts = src.points.map((p) => ({ key: p.key, sid: sid(s, d, p.lon), retro: p.speed < 0 && !/ode$/.test(p.key) })), lagna = src.cusps ? pts.find((p) => p.key === 'asc')!.sid : null;
  return <><div className="fields"><Sel label="Style" value={style} set={(v) => setStyle(v as typeof style)} options={[['south', 'South Indian'], ['north', 'North Indian']]} /></div>
    <p>{s.zodiac === 'tropical' ? 'Lahiri ayanamsha' : 'Ayanamsha'} {dms(d.ayanamsha)}. Whole signs from the Lagna.{!src.cusps && ' Birth time unknown: no Lagna.'} Retrograde planets are red.</p>
    <div className="two"><VedicChart title="Rashi (D1)" points={pts} lagna={lagna} style={style} divide={1} /><VedicChart title="Navamsa (D9)" points={pts} lagna={lagna} style={style} divide={9} /></div>
    <Table head={['Point', 'Sidereal position', 'House', 'Nakshatra', 'Pada', 'Ruler', 'Navamsa']} rows={pts.filter((p) => p.key !== 'vertex').map((p) => { const n = X.nakshatra(p.sid); return [<Name k={p.key} />, <Pos lon={p.sid} />, lagna === null ? '–' : ((X.signOf(p.sid) - X.signOf(lagna) + 12) % 12) + 1, n.name, n.pada, <Name k={n.lord} />, signName(X.navamsa(p.sid))]; })} /></>;
}
function Declinations({ src, s }: V) {
  const [orb, setOrb] = useState(1), day = useTool<DayData>(src.at, s, { kind: 'day' }), eps = day.data?.obliquity ?? 23.44, pts = src.points.filter((p) => p.key !== 'southNode');
  if (!src.at) return need(NO_SKY);
  const pairs = pts.flatMap((p, i) => pts.slice(i + 1).flatMap((q) => ([['Parallel', p.dec - q.dec], ['Contraparallel', p.dec + q.dec]] as const).filter(([, o]) => Math.abs(o) <= orb).map(([t, o]) => ({ p, q, t, o: Math.abs(o) })))).sort((a, b) => a.o - b.o);
  return <><div className="fields"><Num label="Orb (°)" value={orb} set={setOrb} min={0.1} max={3} step={0.1} /></div><div className="two">
    <Table head={['Point', 'Declination', '']} rows={[...pts].sort((a, b) => b.dec - a.dec).map((p) => [<Name k={p.key} />, <N>{dms(p.dec, true)}</N>, Math.abs(p.dec) > eps + 1e-4 ? 'Out of bounds' : ''])} />
    <Table head={['Point', 'Aspect', 'Point', 'Orb']} rows={pairs.map((x) => [<Name k={x.p.key} />, x.t, <Name k={x.q.key} />, <N>{dms(x.o)}</N>])} /></div><p className="hint">Out of bounds: beyond the Sun's greatest declination, {dms(eps)}.</p></>;
}
type PlaneRow = { key: PointKey; az: number; alt: number; dist: number | null; speed: number; speedPercent: number | null };
function Planes({ src, s }: V) {
  const at = src.at, r = useTool<PlaneRow[]>(at, s, { kind: 'planes', points: src.points.map(({ key, ra, dec, dist, speed }) => ({ key, ra, dec, dist, speed })) });
  if (!at) return need(NO_SKY);
  if (!r.data) return <Load error={r.error} />;
  const by = new Map(r.data.map((x) => [x.key, x]));
  return <><Table head={['Point', 'Longitude', 'Latitude', 'Right asc.', 'Declination', 'Azimuth', 'Altitude', 'Speed / day', '% of mean', 'Distance (AU)']} rows={src.points.map((p) => { const x = by.get(p.key), body = p.key in BODIES; return [<Name k={p.key} />, <Pos lon={p.lon} />, <N>{dms(p.lat, true)}</N>, <N>{dms(p.ra)}</N>, <N>{dms(p.dec, true)}</N>, <N>{x && dms(x.az)}</N>, <N>{x && dms(x.alt, true)}</N>, <N>{body ? dms(p.speed, true) : '–'}</N>, <N>{x?.speedPercent == null ? '–' : `${Math.round(x.speedPercent)}%`}</N>, <N>{p.dist?.toFixed(5) ?? '–'}</N>]; })} />
    <p className="hint">Azimuth is counted from the north, clockwise. Altitude does not include refraction.{!src.cusps && ' Birth time unknown: azimuth and altitude are for noon.'}</p></>;
}
function Stars({ src, s }: V) {
  const [orb, setOrb] = useState(1), [all, setAll] = useState(false), r = useTool<Star[]>(src.at, s, { kind: 'stars' });
  if (!src.at) return need(NO_SKY);
  if (!r.data) return <Load error={r.error} />;
  const rows = r.data.map((x) => ({ x, c: src.points.filter((p) => Math.abs(arc(p.lon, x.lon)) <= orb), p: src.points.filter((p) => Math.abs(p.dec - x.dec) <= orb), q: src.points.filter((p) => Math.abs(p.dec + x.dec) <= orb) })).filter((y) => all || y.c.length || y.p.length || y.q.length);
  return <><div className="fields"><Num label="Orb (°)" value={orb} set={setOrb} min={0.1} max={3} step={0.1} /></div><label className="chk"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />Show all {r.data.length} stars</label>
    <Table head={['Star', 'Position', 'Latitude', 'Declination', 'Magnitude', 'Conjunct', 'Parallel', 'Contraparallel']} rows={rows.map(({ x, c, p, q }) => [x.name, <Pos lon={x.lon} />, <N>{dms(x.lat, true)}</N>, <N>{dms(x.dec, true)}</N>, <N>{x.mag?.toFixed(2) ?? '–'}</N>, <Glyphs l={c.map((k) => k.key)} />, <Glyphs l={p.map((k) => k.key)} />, <Glyphs l={q.map((k) => k.key)} />])} /></>;
}
function Nodes({ src, s }: V) {
  const [from, setFrom] = useState<'helio' | 'geo'>('helio'), r = useTool<NodeRow[]>(src.at, s, { kind: 'nodes' });
  if (!src.at) return need(NO_SKY);
  if (!r.data) return <Load error={r.error} />;
  return <><div className="fields"><Sel label="Seen from" value={from} set={(v) => setFrom(v as typeof from)} options={[['helio', 'The Sun'], ['geo', 'The Earth']]} /></div><Table head={['Planet', 'Ascending node', 'Descending node', 'Perihelion', 'Aphelion', 'Conjunct (1°)']} rows={r.data.map((x) => [<Name k={x.key} />, ...x[from].map((l) => <Pos lon={l} />), <Glyphs l={src.points.filter((p) => x[from].slice(0, 2).some((l) => Math.abs(arc(p.lon, l)) <= 1)).map((p) => p.key)} />])} /><p className="hint">Mean nodes; Pluto's are those of its orbit at the date. The last column lists chart points within 1° of either node.</p></>;
}
function Uranian({ src, s }: V) {
  const r = useTool<Extra[]>(src.at, s, { kind: 'uranian' });
  if (!src.at) return need(NO_SKY);
  if (!r.data) return <Load error={r.error} />;
  return <><Table head={['Point', 'Position', 'Latitude', 'Declination', 'Speed / day', 'Hard aspects within 1°']} rows={r.data.map((x) => [x.name, <span><Pos lon={x.lon} />{x.speed < 0 && <em className="retro">R</em>}</span>, <N>{dms(x.lat, true)}</N>, <N>{dms(x.dec, true)}</N>, <N>{dms(x.speed, true)}</N>, <Glyphs l={src.points.filter((p) => Math.abs(X.offMod(p.lon - x.lon, 45)) <= 1).map((p) => p.key)} />])} /><p className="hint">Hypothetical points of the Hamburg school. No physical bodies exist at these places. Hard aspects are multiples of 45°.</p></>;
}
function Day({ src, d, s }: DayProps) {
  const at = src.at!, sn = src.points.find((p) => p.key === 'sun')!, mn = src.points.find((p) => p.key === 'moon'), [ay, setAy] = useState('raman'), sidOf = (x: number) => (ay === 'raman' ? norm360((s.zodiac === 'sidereal' ? x + d.ayanamsha : x) - d.raman) : sid(s, d, x));
  const decan = (label: string, x: number, exalt: number) => { const y = sidOf(x), o = Math.abs(arc(y, exalt)); return [label, <Pos lon={y} />, <Name k={X.decanRuler(y)} />, <N>{dms(o)}</N>]; };
  return <><dl><div><dt>Sunrise</dt><dd>{local(at, d.sunrise)}</dd></div><div><dt>Sunset</dt><dd>{local(at, d.sunset)}</dd></div><div><dt>Sect</dt><dd>{src.cusps ? (d.day ? 'Day' : 'Night') : 'time unknown'}</dd></div><div><dt>Ruler of the day</dt><dd>{d.dayRuler ? pointLabel(d.dayRuler) : '–'}</dd></div><div><dt>Ruler of the hour</dt><dd>{d.hourRuler ? `${pointLabel(d.hourRuler)} (hour ${d.hour! + 1})` : '–'}</dd></div><div><dt>Moon</dt><dd>{d.phase}, {Math.round(d.lit * 100)}% lit, {d.elongation.toFixed(1)}° from the Sun</dd></div><div><dt>Previous {d.syzygy.full ? 'Full' : 'New'} Moon</dt><dd>{local(at, d.syzygy.jd)}</dd></div></dl>
    <p className="hint">Times: {zoneText(at)}. Sunrise and sunset are for the Sun's upper edge with refraction. The planetary day starts at sunrise.</p>
    <div className="two"><div><h3>Planetary hours</h3>{d.hours.length ? <Table head={['Hour', 'Starts', 'Ruler', '']} on={(i) => i === d.hour} rows={d.hours.map((h, i) => [i + 1, <N>{local(at, h.start)}</N>, <Name k={h.ruler} />, h.day ? 'Day' : 'Night'])} /> : need('The Sun does not rise and set here on this day.')}</div>
      <div><h3>Conjunctions with the angles, this day</h3><Table head={['Point', 'Asc', 'MC', 'Dsc', 'IC']} rows={d.angles.map((a) => [<Name k={a.key} />, ...[a.asc, a.mc, a.dsc, a.ic].map((t) => <N>{t === null ? '–' : local(at, t).slice(-8)}</N>)])} />
        <h3>Sidereal decans of the Sun and Moon</h3><div className="fields"><Sel label="Ayanamsha" value={ay} set={setAy} options={[['raman', 'Raman'], ['own', s.zodiac === 'sidereal' ? 'As in Preferences' : 'Lahiri']]} /></div><Table head={['', 'Sidereal position', 'Decan ruler', 'From exaltation']} rows={[decan('Sun', sn.lon, 10), ...(mn ? [decan('Moon', mn.lon, 33)] : [])]} />
        <p className="hint">Decans are ruled through the signs of the same element. Exaltation degrees: Sun 10° Aries, Moon 3° Taurus.</p></div></div></>;
}
const PH = { 0: '● New Moon', 90: '◐ First quarter', 180: '○ Full Moon', 270: '◑ Last quarter' } as const;
const natalHits = (natal: ChartResult, lon: number, orb: number) => natal.points.filter((p) => Math.abs(X.offMod(p.lon - lon, 90)) <= orb).map((p) => p.key);
const yearStart = (when: Moment, y: number): Moment => ({ ...when, jd: jdFromLocal(when, { year: y, month: 1, day: 1, hour: 0, minute: 0, second: 0 }) });
function Lunations({ s, when, natal, onGo }: V) {
  const [y, setY] = useState(localOf(when).year), [years, setYears] = useState('1'), [show, setShow] = useState<number[]>([0, 90, 180, 270]), r = useTool<Lunation[]>(yearStart(when, y), s, { kind: 'lunations', years: +years });
  return <><div className="fields"><Num label="From January" value={y} set={setY} min={-2998} max={2997} /><Sel label="Years" value={years} set={setYears} options={[['1', '1'], ['2', '2']]} /></div>
    <div className="bar">{([0, 90, 180, 270] as const).map((p) => <label key={p} className="chk"><input type="checkbox" checked={show.includes(p)} onChange={(e) => setShow(e.target.checked ? [...show, p] : show.filter((x) => x !== p))} />{PH[p]}</label>)}</div>
    {r.data ? <Table head={[`Date (${when.place || 'local'})`, 'Phase', 'Moon', 'Natal points, 0° to 180° by 90° (2°)']} rows={r.data.filter((l) => show.includes(l.phase)).map((l) => [<button className="link n" onClick={() => onGo(l.jd)}>{local(when, l.jd)}</button>, PH[l.phase], <Pos lon={l.lon} />, <Glyphs l={natalHits(natal, l.lon, 2)} />])} /> : <Load error={r.error} />}</>;
}
function Eclipses({ s, when, natal, onGo }: V) {
  const [type, setType] = useState<'solar' | 'lunar'>('solar'), [n, setN] = useState(12), [back, setBack] = useState(false), r = useTool<Eclipse[]>(when, s, { kind: 'eclipses', type, count: n, back });
  return <><div className="fields"><Sel label="Type" value={type} set={(v) => setType(v as typeof type)} options={[['solar', 'Solar'], ['lunar', 'Lunar']]} /><Num label="Number" value={n} set={setN} min={1} max={50} /><Sel label="Direction" value={back ? 'b' : 'f'} set={(v) => setBack(v === 'b')} options={[['f', 'After the event date'], ['b', 'Before the event date']]} /></div>
    {r.data ? <Table head={['Maximum (UTC)', `Local (${when.place || 'local'})`, 'Type', type === 'solar' ? 'Sun' : 'Moon', 'Natal points, 0° to 180° by 90° (3°)']} rows={r.data.map((e) => [<button className="link n" onClick={() => onGo(e.jd)}>{whenText({ ...when, tz: 'UTC', jd: e.jd })}</button>, <N>{local(when, e.jd)}</N>, e.type, <Pos lon={e.lon} />, <Glyphs l={natalHits(natal, e.lon, 3)} />])} /> : <Load error={r.error} />}
    <p className="hint">Eclipses anywhere on Earth. They may not be visible from the place chosen.</p></>;
}
function Ephemeris({ s, when, onGo }: V) {
  const [start, setStart] = useState(() => { const c = localOf(when); return { y: c.year, m: c.month, d: 1 }; }), [unit, setUnit] = useState<Unit>('day'), [n, setN] = useState(31), [helio, setHelio] = useState(false), [dec, setDec] = useState(false), [utc, setUtc] = useState(true);
  const zone: Moment = utc ? { ...when, tz: 'UTC' } : when, at = { ...zone, jd: jdFromLocal(zone, { year: start.y, month: start.m, day: 1, hour: 0, minute: 0, second: 0 }) };
  const r = useTool<EphemerisRow[]>(at, s, { kind: 'ephemeris', unit, count: n, helio }), keys = s.bodies.filter((k) => k !== 'southNode' && !(helio && (k === 'moon' || k === 'node' || k === 'lilith')));
  const cell = (row: EphemerisRow, i: number, j: number) => { const p = row.p[j], q = r.data![i - 1]?.p[j]; if (!p) return '–'; const d = Math.floor(p.lon * 60 + 1e-6) % 1800, enter = q && X.signOf(q.lon) !== X.signOf(p.lon); return <span className={`eph ${enter ? 'hit' : ''}`}><N>{String(Math.floor(d / 60)).padStart(2, '0')}</N><Glyph k={X.signNames[X.signOf(p.lon)]} size={13} title={signName(X.signOf(p.lon))} /><N>{String(d % 60).padStart(2, '0')}</N>{p.speed < 0 && <em className="retro">R</em>}{dec && <small>{dms(p.dec, true).slice(0, -3)}</small>}</span>; };
  return <><div className="fields"><Num label="Year" value={start.y} set={(y) => setStart({ ...start, y })} min={-2999} max={2599} /><Num label="From month" value={start.m} set={(m) => setStart({ ...start, m })} min={1} max={12} /><Sel label="Step" value={unit} set={(v) => setUnit(v as Unit)} options={Object.entries(UNITS).filter(([k]) => k !== 'minute')} /><Num label="Rows" value={n} set={setN} min={1} max={400} /><Sel label="Centre" value={helio ? 'h' : 'g'} set={(v) => setHelio(v === 'h')} options={[['g', 'Earth'], ['h', 'Sun']]} /><Sel label="Time" value={utc ? 'u' : 'l'} set={(v) => setUtc(v === 'u')} options={[['u', '00:00 UTC'], ['l', '00:00 at the event place']]} /></div>
    <label className="chk"><input type="checkbox" checked={dec} onChange={(e) => setDec(e.target.checked)} />Show declinations</label>
    {r.data ? <Table head={['Date', ...keys.map((k: BodyKey) => helio && k === 'sun' ? 'Earth' : <Glyph key={k} k={k} size={17} title={pointLabel(k)} />)]} rows={r.data.map((row, i) => [<button className="link n" onClick={() => onGo(row.jd)}>{unit === 'hour' ? whenText({ ...zone, jd: row.jd }).slice(0, -3) : whenText({ ...zone, jd: row.jd }).slice(0, -9)}</button>, ...row.p.map((_, j) => cell(row, i, j))])} /> : <Load error={r.error} />}
    <p className="hint">Marked cells: the planet has entered a new sign since the row above.</p></>;
}
function Dates() {
  const [d, setD] = useState(4), [m, setM] = useState(10), [y, setY] = useState(1582), [cal, setCal] = useState<'julian' | 'gregorian'>('julian'), jd = julianDay(y, m, d, cal), b = civilDate(jd, cal), valid = b.day === d && b.month === m, o = civilDate(jd, cal === 'julian' ? 'gregorian' : 'julian');
  return <><div className="fields"><Num label="Day" value={d} set={setD} min={1} max={31} /><Num label="Month" value={m} set={setM} min={1} max={12} /><Num label="Year (0 = 1 BC)" value={y} set={setY} min={-2999} max={2999} /><Sel label="Calendar" value={cal} set={(v) => setCal(v as typeof cal)} options={[['julian', 'Julian'], ['gregorian', 'Gregorian']]} /></div>
    {valid ? <Table narrow head={['Calendar', 'Date']} rows={[[cal === 'julian' ? 'Julian' : 'Gregorian', <N>{fmtDate(y, m, d)}</N>], [cal === 'julian' ? 'Gregorian' : 'Julian', <b><N>{fmtDate(o.year, o.month, o.day)}</N></b>], ['Day of the week', ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][((Math.floor(jd + 0.5) % 7) + 7) % 7]], ['Julian day at 0h', <N>{jd.toFixed(1)}</N>]]} /> : <p className="err">That date does not exist in this calendar.</p>}
    <p className="hint">Both calendars are extended backwards and forwards. The Gregorian calendar was introduced on 15-Oct-1582, and later in many countries.</p></>;
}

const day = (render: (p: DayProps) => ReactNode) => function WithDay(p: V) { return <D {...p} render={render} />; };
const VIEWS: Record<ToolKey, (p: V) => ReactNode> = {
  midpoints: Midpoints, trees: (p) => <Midpoints {...p} tree />, dial: DialTool, harmonics: Harmonics, patterns: Patterns, derived: Derived, balance: Balance, dominance: Dominance,
  dignities: day((p) => <Dignities {...p} />), lots: day((p) => <Lots {...p} />), firdar: day((p) => <Firdar {...p} />), dasha: day((p) => <Dasha {...p} />), vedic: day((p) => <Vedic {...p} />),
  declinations: Declinations, planes: Planes, stars: Stars, nodes: Nodes, uranian: Uranian, day: day((p) => <Day {...p} />), lunations: Lunations, eclipses: Eclipses, ephemeris: Ephemeris, dates: Dates,
  aspectarium: Aspectarium, scan: AspectScan, midscan: MidpointScan, curves: Curves, question: AskEvent, life: LifeCheck, interpret: Interpret, phrases: PhraseEditor,
};
/** Tools that always use the natal chart, or none. */
const NATAL_ONLY: ToolKey[] = ['firdar', 'dasha', 'lunations', 'eclipses', 'ephemeris', 'dates', 'aspectarium', 'scan', 'midscan', 'curves', 'question', 'life', 'phrases'];

export function Tools({ sources, tool, setTool, level, ...p }: Props) {
  const [w, setW] = useState(0), [copied, setCopied] = useState(''), box = useRef<HTMLDivElement>(null);
  const fixed = NATAL_ONLY.includes(tool), src = sources[fixed ? 0 : w] ?? sources[0], View = VIEWS[tool], name = Object.values(TOOLS).map((g) => (g as Record<string, string>)[tool]).find(Boolean);
  useEffect(() => setCopied(''), [tool]);
  // Tab separated text, which Excel pastes into cells.
  const copy = async () => { const t = [...box.current!.querySelectorAll('table')].map((x) => [...x.rows].map((r) => [...r.cells].map((c) => c.textContent!.trim().replace(/\s+/g, ' ')).join('\t')).join('\n')).join('\n\n'); try { await navigator.clipboard.writeText(t); setCopied('Copied'); } catch { setCopied('Copying was blocked by the browser'); } };
  return (
    <div className="tools">
      <nav className="card toolnav" aria-label="Tools">{groups(level).map(([g, l]) => <div key={g}><h4>{g}</h4>{Object.entries(l).map(([k, v]) => <button key={k} className={tool === k ? 'on' : ''} aria-current={tool === k ? 'true' : undefined} onClick={() => setTool(k as ToolKey)}>{v}</button>)}</div>)}</nav>
      <section className="card tool" ref={box}>
        <div className="bar"><h2 className="grow">{name}</h2>{!fixed && sources.length > 1 && <div className="seg" role="group" aria-label="Wheel analysed">{sources.map((x, i) => <button key={i} className="btn small" aria-pressed={src === x} onClick={() => setW(i)}>{x.label}</button>)}</div>}<span role="status">{copied}</span><button className="btn small" onClick={() => void copy()}>Copy tables</button></div>
        <View key={tool} {...p} src={src} first={sources[0]} />
      </section>
    </div>
  );
}
