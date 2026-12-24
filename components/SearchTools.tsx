'use client';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as X from '@/lib/astro/analysis';
import { crossAspects } from '@/lib/astro/aspects';
import { MAX_STEPS, STEP_UNITS, THEMES, curves, factorsAt, peaks, relevance, type CurveRun, type Track } from '@/lib/astro/curves';
import { UNITS, step, type Unit } from '@/lib/astro/moment';
import { comparable, pairId, parallels, resonances, type Resonance } from '@/lib/astro/resonance';
import type { ScanMethod, ScanOptions, ScanResult, ScanRow, Timeline } from '@/lib/astro/scan';
import { ASPECTS, ASPECT_KEYS, BODIES, METHODS, arc, pointLabel, signName, type Aspect, type AspectKey, type BodyKey, type ChartResult, type Moment, type Point, type PointKey, type Settings } from '@/lib/astro/types';
import { api } from '@/lib/client';
import { birthDate, birthTime, dms, place } from '@/lib/format';
import type { CurveSet } from '@/lib/server/store';
import { Dialog } from './Dialog';
import { DateFields, whenText, zoneText } from './ForecastBar';
import { Glyph } from './Glyph';
import { Name, Pos } from './Tables';
import { Load, N, Num, Sel, Table, need, useKept } from './ToolParts';
import type { V } from './Tools';
import { Wheel, ringId, type Line } from './Wheel';

const msg = (e: unknown) => (e as Error).message;
const day = (m: Moment, jd: number) => whenText({ ...m, jd }).slice(0, -9);
const minute = (m: Moment, jd: number) => whenText({ ...m, jd }).slice(0, -3);
const Asp = ({ type }: { type: AspectKey }) => <span className={`nm asp-${ASPECTS[type].nature}`}><Glyph k={type} size={14} />{ASPECTS[type].label}</span>;
const Chk = ({ label, on, set, disabled }: { label: ReactNode; on: boolean; set: (v: boolean) => void; disabled?: boolean }) => <label className="chk"><input type="checkbox" disabled={disabled} checked={on} onChange={(e) => set(e.target.checked)} />{label}</label>;
/** A row of buttons of which any number can be on. */
function Toggles<K extends string>({ label, all, on, set, show }: { label: string; all: readonly K[]; on: K[]; set: (v: K[]) => void; show: (k: K) => { text: string; node: ReactNode } }) {
  return <div className="toggles" role="group" aria-label={label}><span>{label}</span>{all.map((k) => { const x = show(k); return <button key={k} className="btn small" aria-pressed={on.includes(k)} aria-label={x.text} title={x.text} onClick={() => set(on.includes(k) ? on.filter((y) => y !== k) : all.filter((y) => y === k || on.includes(y)))}>{x.node}</button>; })}
    <button className="link" onClick={() => set(on.length === all.length ? [] : [...all])}>{on.length === all.length ? 'None' : 'All'}</button></div>;
}
const glyph = (k: PointKey | AspectKey) => ({ text: k in ASPECTS ? ASPECTS[k as AspectKey].label : pointLabel(k as PointKey), node: <Glyph k={k} size={16} /> });

// ---- Timeline of one transit
type Ask = { key: BodyKey; aspect: AspectKey; natal: PointKey; jd: number };
const KIND = { entry: 'Enters orb', exact: 'Exact', exit: 'Leaves orb', retro: 'Turns retrograde', direct: 'Turns direct' } as const;
function useWidth(): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null), [w, setW] = useState(800);
  useEffect(() => { const o = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width)))); o.observe(ref.current!); return () => o.disconnect(); }, []);
  return [ref, w];
}
function TimelineDialog({ ask, onClose, ...p }: V & { ask: Ask; onClose: () => void }) {
  const [r, setR] = useState<Timeline | null>(null), [error, setError] = useState(''), orb = Math.max(0.1, p.s.orbSets.TR[ask.aspect].orb), [box, w] = useWidth();
  const body = JSON.stringify({ kind: 'timeline', birth: p.birth, relocate: p.relocate, when: { ...p.when, jd: ask.jd }, settings: p.s, key: ask.key, aspect: ask.aspect, natal: ask.natal, orb });
  useEffect(() => { const c = new AbortController(); setR(null); setError(''); api<Timeline>('/api/scan', 'POST', JSON.parse(body), c.signal).then(setR).catch((e) => { if (e.name !== 'AbortError') setError(msg(e)); }); return () => c.abort(); }, [body]);
  const H = 150, x = (jd: number) => 44 + ((jd - r!.curve[0].jd) / (r!.curve.at(-1)!.jd - r!.curve[0].jd)) * (w - 56), top = r ? Math.max(orb * 1.25, ...r.curve.map((c) => Math.abs(c.off))) : 1, y = (o: number) => H / 2 - (o / top) * (H / 2 - 10);
  return <Dialog title="Timeline of a transit" onClose={onClose}>
    <p className="nm wrapnm"><Name k={ask.key} /><Asp type={ask.aspect} />natal <Name k={ask.natal} /> <span>orb {orb}°</span></p>
    <div ref={box}>{!r ? <Load error={error} /> : <>
      <svg className="plot" width={w} height={H + 18} role="img" aria-label="Distance from the exact aspect over time">
        <rect x={44} y={y(orb)} width={w - 56} height={y(-orb) - y(orb)} className="band" />
        {[orb, 0, -orb].map((o) => <g key={o}><line x1={44} x2={w - 12} y1={y(o)} y2={y(o)} className="rule" /><text x={40} y={y(o)} textAnchor="end" dominantBaseline="central">{o > 0 ? '+' : ''}{o}°</text></g>)}
        {r.now !== null && <><line x1={x(r.now)} x2={x(r.now)} y1={8} y2={H} className="now" /><text x={x(r.now)} y={6} textAnchor="middle" dominantBaseline="central">chosen date</text></>}
        <path d={'M' + r.curve.map((c) => `${x(c.jd).toFixed(1)} ${y(c.off).toFixed(1)}`).join('L')} className="curve" />
        {r.events.map((e, i) => <g key={i} className={`ev ${e.kind}`} onClick={() => p.onGo(e.jd)}><title>{`${KIND[e.kind]}: ${minute(p.when, e.jd)}`}</title><circle cx={x(e.jd)} cy={y(e.off)} r={12} className="hit0" />{e.kind === 'exact' ? <path d={`M${x(e.jd)} ${y(0) - 7}l6 7l-6 7l-6 -7z`} /> : <circle cx={x(e.jd)} cy={y(e.off)} r={e.kind === 'retro' || e.kind === 'direct' ? 3.5 : 5} />}</g>)}
        <text x={44} y={H + 10}>{day(p.when, r.curve[0].jd)}</text><text x={w - 12} y={H + 10} textAnchor="end">{day(p.when, r.curve.at(-1)!.jd)}</text>
      </svg>
      <Table head={['Event', `Date (${zoneText(p.when)} now)`, 'From exact']} rows={r.events.map((e) => [e.kind === 'exact' ? <b>{KIND[e.kind]}</b> : KIND[e.kind], <button className="link n" onClick={() => p.onGo(e.jd)}>{minute(p.when, e.jd)}</button>, <N>{dms(e.off, true)}</N>])} />
      <p className="hint">Circles: the planet enters or leaves the orb set for transits. Diamonds: exact. Small dots: stations. Click a date to see the chart. Local time at {place(p.when)}.</p></>}</div>
  </Dialog>;
}

// ---- Dynamic aspectarium
type Side = { ring: number | null; name: string; points: Point[] };
export function Aspectarium(p: V) {
  const { natal, rings, s, set, dark } = p, [pair, setPair] = useKept<string>('asp.pair', () => (rings.length ? '0n' : 'n')), [list, setList] = useKept('asp.list', () => false), [par, setPar] = useKept('asp.par', () => false), [parOrb, setParOrb] = useKept('asp.parOrb', () => 1);
  const [picked, setPicked] = useState<string[]>([]), [hover, setHover] = useState<string | null>(null), [ask, setAsk] = useState<Ask | null>(null), [opts, setOpts] = useState(false);
  const short = (i: number) => rings[i].method + (rings[i].method === 'SY' ? rings[i].label.slice(9) : '');
  const choices: [string, string][] = [['n', 'Natal'], ...rings.flatMap((_, i): [string, string][] => [[`${i}n`, `${short(i)} to natal`], [`${i}`, short(i)]]), ...(rings.length === 2 ? [['10', `${short(1)} to ${short(0)}`] as [string, string]] : [])];
  const now = choices.some(([k]) => k === pair) ? pair : 'n', o = s.resonance;
  const side = (c: string): Side => (c === 'n' ? { ring: null, name: 'Natal', points: natal.points } : { ring: +c, name: short(+c), points: rings[+c].points });
  const A = side(now[0]), B = side(now[1] ?? now[0]), same = now.length === 1, id = (x: Side, k: PointKey) => (x.ring === null ? k : ringId(x.ring, k));
  const aspects: Aspect[] = now === 'n' ? natal.aspects : same ? rings[+now].own : now[1] === 'n' ? rings[+now[0]].toNatal : crossAspects(A.points, B.points, () => null, s.orbSets[rings[1].method], s);
  const key = (a: Pick<Aspect, 'a' | 'b'>) => `${id(A, a.a)}>${id(B, a.b)}`, lines: Line[] = aspects.map((a) => ({ ...a, a: id(A, a.a), b: id(B, a.b) })), shown = picked.length ? lines.filter((l) => picked.includes(`${l.a}>${l.b}`)) : lines;
  const by = new Map(aspects.flatMap((a) => (same ? [[`${a.a}|${a.b}`, a], [`${a.b}|${a.a}`, a]] as const : [[`${a.a}|${a.b}`, a]] as const)));
  useEffect(() => setPicked([]), [now]);
  const cross = now.length === 2 && now[1] === 'n', ring = cross ? rings[+now[0]] : null, reso = useMemo(() => (ring && s.resonance.show ? resonances(natal.points, ring.points, ring.method, s) : new Map<string, Resonance>()), [ring, natal, s]);
  const flat = A.ring !== null && rings[A.ring].arc !== null || B.ring !== null && rings[B.ring].arc !== null, P = par && !flat ? parallels(A.points, B.points, parOrb, same) : [];
  const toggle = (k: string) => setPicked(picked.includes(k) ? picked.filter((x) => x !== k) : [...picked, k]);
  const canTime = (a: Pick<Aspect, 'a' | 'b'>) => ring?.method === 'TR' && !s.forecast.trConverse && a.a in BODIES, time = (a: Aspect) => setAsk({ key: a.a as BodyKey, aspect: a.type, natal: a.b, jd: p.when.jd });
  // Pointing at a planet lights up the pairs in resonance with it.
  const hk = hover?.split(':').at(-1) as PointKey | undefined, near = hk ? [...reso.values()].filter((r) => r.kind !== 'still' && (r.a === hk || r.b === hk)) : [];
  const marks = Object.fromEntries(near.flatMap((r) => [r.a, r.b].map((k) => [ringId(+now[0], k), r.kind]))) as Record<string, 'resonance' | 'repetition'>;
  const pa = (x: Resonance['natal'], angle: number) => (x ? <><Glyph k={x.type} size={14} title={ASPECTS[x.type].label} /> {dms(x.orb)}</> : <N>{dms(angle)}</N>);
  const resoRows = [...reso.values()].filter((r) => r.kind !== 'still').sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'repetition' ? -1 : 1));
  const up = (x: Partial<Settings['resonance']>) => set({ resonance: { ...o, ...x } });
  return <>
    <div className="bar"><div className="seg" role="group" aria-label="Wheels compared">{choices.map(([k, v]) => <button key={k} className="btn small" aria-pressed={now === k} onClick={() => setPair(k)}>{v}</button>)}</div>
      <div className="seg"><button className="btn small" aria-pressed={!list} onClick={() => setList(false)}>Grid</button><button className="btn small" aria-pressed={list} onClick={() => setList(true)}>List</button></div>
      <button className="btn small" aria-pressed={opts} onClick={() => setOpts(!opts)}>Options</button>{picked.length > 0 && <button className="btn small" onClick={() => setPicked([])}>Draw all again</button>}</div>
    {!rings.length && <p className="hint">Add a middle wheel on the chart page to compare it with the natal chart and to see resonances.</p>}
    {opts && <div className="card sub"><h3>Resonances and repetitions</h3><div className="fields">
      <Sel label="Rule" value={o.rule} set={(v) => up({ rule: v as typeof o.rule })} options={[['any', 'Any aspect'], ['group', 'Same group']]} />
      <Num label="Repetition orb (°)" value={o.repOrb} set={(v) => up({ repOrb: v })} min={0.1} max={10} step={0.1} /><Num label="Least motion, SP and TP (°)" value={o.minMotion} set={(v) => up({ minMotion: v })} min={0} max={180} />
      {o.force && <><Num label="Natal orb (°)" value={o.natalOrb} set={(v) => up({ natalOrb: v })} min={0.1} max={10} step={0.1} /><Num label="Other wheel orb (°)" value={o.ringOrb} set={(v) => up({ ringOrb: v })} min={0.1} max={10} step={0.1} /></>}</div>
      <Chk label="Show resonances and repetitions" on={o.show} set={(v) => up({ show: v })} /><Chk label="Tell repetitions apart from resonances" on={o.repetitions} set={(v) => up({ repetitions: v })} /><Chk label="Replace the orbs of Preferences for resonances" on={o.force} set={(v) => up({ force: v })} />
      <p className="hint">Groups: tension 45° 90° 135° 180°, harmony 60° 120°, adjustment 30° 150°. These orbs are multiplied by 0.75 when the slower point is Jupiter, Saturn or a node, and by 0.5 for Uranus to Pluto, Chiron and Pholus.</p>
      <h3>Declination</h3><Chk label="Parallels and contraparallels in the list" on={par} set={setPar} />{par && <div className="fields"><Num label="Orb (°)" value={parOrb} set={setParOrb} min={0.1} max={3} step={0.1} /></div>}</div>}
    <div className={`two ${list ? 'aslist' : ''}`}>
      <div><Wheel chart={natal} settings={{ ...s, showAspects: true }} dark={dark} rings={rings} draw={shown} marks={marks} onHover={setHover} />
        <p className="status" role="status">{near.length ? near.slice(0, 3).map((r) => <span key={pairId(r.a, r.b)}>{r.kind === 'repetition' ? 'Repetition' : 'Resonance'}: {pointLabel(r.a)} and {pointLabel(r.b)}, natal {r.natal ? ASPECTS[r.natal.type].label.toLowerCase() : dms(r.natalAngle)}, {ring!.method} {r.ring ? ASPECTS[r.ring.type].label.toLowerCase() : dms(r.ringAngle)}. </span>) : reso.size ? 'Point at a planet on the wheel to see its resonances.' : ''}</p></div>
      <div className="scroll">
        {!list ? <div className="agrid" role="table" aria-label="Aspect grid">
          {!same && <div role="row"><div className="cell" />{B.points.map((q) => <div role="columnheader" className="cell head" key={q.key} title={`${B.name} ${pointLabel(q.key)}`}><Glyph k={q.key} size={17} title={`${B.name} ${pointLabel(q.key)}`} /></div>)}</div>}
          {A.points.map((a, i) => <div role="row" key={a.key}>
            {!same && <div role="rowheader" className="cell head" title={`${A.name} ${pointLabel(a.key)}`}><Glyph k={a.key} size={17} title={`${A.name} ${pointLabel(a.key)}`} /></div>}
            {(same ? B.points.slice(0, i) : B.points).map((b) => {
              const x = by.get(`${a.key}|${b.key}`), r = reso.get(pairId(a.key, b.key)), on = !!x && picked.includes(key(x)), rt = r && (r.kind === 'still' ? 'Pair without motion in this progression' : `${r.kind === 'repetition' ? 'Repetition' : 'Resonance'}: ${r.natal ? ASPECTS[r.natal.type].label.toLowerCase() : dms(r.natalAngle)} in the natal chart, ${r.ring ? ASPECTS[r.ring.type].label.toLowerCase() : dms(r.ringAngle)} in ${A.name}`);
              const title = [x && `${A.name} ${pointLabel(x.a)} ${ASPECTS[x.type].label.toLowerCase()} ${B.name} ${pointLabel(x.b)}, orb ${dms(x.orb)}${x.applying === null ? '' : x.applying ? ', applying' : ', separating'}`, a.key !== b.key && rt].filter(Boolean).join('\n') || undefined, cls = `cell ${r && a.key !== b.key ? r.kind : ''} ${on ? 'on' : ''} ${x ? `asp-${ASPECTS[x.type].nature}` : ''}`;
              return x ? <button role="cell" key={b.key} className={cls} title={title} aria-pressed={on} onClick={() => toggle(key(x))} onContextMenu={canTime(x) ? (e) => { e.preventDefault(); time(x); } : undefined}><Glyph k={x.type} size={14} /><small>{x.orb.toFixed(1)}{x.applying === null ? '' : x.applying ? 'a' : 's'}</small></button> : <div role="cell" key={b.key} className={cls} title={title} />;
            })}
            {same && <div className="cell head" title={pointLabel(a.key)}><Glyph k={a.key} size={17} title={pointLabel(a.key)} /></div>}</div>)}
          <p className="hint">{!same && `Rows: ${A.name}. Columns: ${B.name}. `}Click aspects to draw only those you choose. a = applying, s = separating.{ring?.method === 'TR' && ' Right-click an aspect of a planet for its timeline.'}</p>
          {reso.size > 0 && <p className="keys"><span className="cell resonance" /> Resonance <span className="cell repetition" /> Repetition{(ring!.method === 'SP' || ring!.method === 'TP') && <><span className="cell still" /> No motion</>}</p>}
        </div> : <>
          <h3>Longitude ({aspects.length})</h3>
          <Table on={(i) => { const a = [...aspects].sort((x, y) => x.orb - y.orb)[i]; return picked.includes(key(a)); }} head={['Draw', A.name, 'Aspect', B.name, 'Orb', 'Motion', '']} rows={[...aspects].sort((x, y) => x.orb - y.orb).map((a) => [<input type="checkbox" aria-label={`Draw ${pointLabel(a.a)} ${pointLabel(a.b)}`} checked={picked.includes(key(a))} onChange={() => toggle(key(a))} />, <Name k={a.a} />, <Asp type={a.type} />, <Name k={a.b} />, <N>{dms(a.orb)}</N>, a.applying === null ? '–' : a.applying ? 'Applying' : 'Separating', canTime(a) && <button className="btn small" onClick={() => time(a)}>Timeline</button>])} />
          {par && <><h3>Declination ({P.length})</h3>{flat ? <p className="hint">Directed wheels have no declinations of their own.</p> : <Table head={[A.name, 'Aspect', B.name, 'Orb']} rows={P.map((x) => [<Name k={x.a} />, x.contra ? 'Contraparallel' : 'Parallel', <Name k={x.b} />, <N>{dms(x.orb)}</N>])} />}</>}
          {cross && o.show && <><h3>Resonances and repetitions ({resoRows.length})</h3>{comparable(ring!.method) ? <Table head={['Pair', 'Kind', 'Natal', A.name]} rows={resoRows.map((r) => [<span className="nm"><Name k={r.a} />–<Name k={r.b} /></span>, r.kind === 'repetition' ? 'Repetition' : 'Resonance', pa(r.natal, r.natalAngle), pa(r.ring, r.ringAngle)])} /> : <p className="hint">In {METHODS[ring!.method].toLowerCase()} every pair keeps its natal angle, so there is nothing to compare.</p>}</>}
        </>}
      </div></div>
    {ask && <TimelineDialog {...p} ask={ask} onClose={() => setAsk(null)} />}
  </>;
}

// ---- Aspect scan
const SCANS: Record<ScanMethod, string> = { TR: METHODS.TR, SP: METHODS.SP, SA: METHODS.SA, TP: METHODS.TP, PF: METHODS.PF, SD: METHODS.SD, PD: 'Primary directions' };
const what = (r: ScanRow) => (r.kind === 'aspect' ? `${ASPECTS[r.aspect!].label} natal ${pointLabel(r.natal!)}` : r.kind === 'sign' ? `Enters ${signName(r.into!)}` : r.kind === 'house' ? `Enters natal house ${r.into}` : r.retro ? 'Turns retrograde' : 'Turns direct');
type Kept = { rows: ScanRow[]; notes: string[] };
const PAGE = 250;
export function AspectScan(p: V) {
  const { s, when, birth, relocate } = p, bodies: BodyKey[] = s.bodies.filter((k) => k !== 'southNode'), natals: PointKey[] = p.natal.points.map((x) => x.key).filter((k) => k !== 'southNode' && k !== 'vertex');
  const [o, setO] = useKept<ScanOptions>('scan.o', () => ({ methods: ['TR'], points: bodies.filter((k) => ['jupiter', 'saturn', 'uranus', 'neptune', 'pluto'].includes(k)), angles: true, natal: natals, aspects: ['conjunction', 'sextile', 'square', 'trine', 'opposition'], signs: true, houses: true, stations: true, months: 12 }));
  const [from, setFrom] = useKept('scan.from', () => when.jd), who = JSON.stringify([birth, relocate, s.zodiac, s.ayanamsha, s.houseSystem, s.trueNode, s.trueLilith, s.forecast]), [res, setRes] = useKept<Kept | null>(`scan.${who}`, () => null), [add, setAdd] = useKept('scan.add', () => false);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [ask, setAsk] = useState<Ask | null>(null), [max, setMax] = useState(PAGE), [only, setOnly] = useState('all'), [sort, setSort] = useState<'jd' | 'key' | 'natal'>('jd');
  const start = { ...when, jd: from }, up = (x: Partial<ScanOptions>) => setO({ ...o, ...x });
  const go = async () => {
    setBusy(true); setError('');
    try {
      const r = await api<ScanResult>('/api/scan', 'POST', { kind: 'scan', birth, relocate, when: start, settings: s, options: { ...o, points: o.points.filter((k) => bodies.includes(k)) } });
      const id = (x: ScanRow) => [x.method, x.kind, x.key, x.aspect, x.natal, x.into, Math.round(x.jd * 100)].join(), old = add && res ? res.rows : [], have = new Set(old.map(id));
      setRes({ rows: [...old, ...r.rows.filter((x) => !have.has(id(x)))].sort((a, b) => a.jd - b.jd), notes: r.notes }); setMax(PAGE);
    } catch (e) { setError(msg(e)); } finally { setBusy(false); }
  };
  const rows = (res?.rows ?? []).filter((r) => only === 'all' || r.method === only || r.kind === only), order = (k: PointKey | undefined) => (k ? natals.indexOf(k) : 99);
  if (sort !== 'jd') rows.sort((a, b) => (sort === 'key' ? order(a.key) - order(b.key) : order(a.natal) - order(b.natal)) || a.jd - b.jd);
  const csv = () => {
    const t = [['Date', 'Time', 'Method', 'Point', 'Event', 'Motion'], ...rows.map((r) => [day(when, r.jd), whenText({ ...when, jd: r.jd }).slice(-8), r.method, pointLabel(r.key), what(r), r.kind === 'station' ? '' : r.retro ? 'Retrograde' : 'Direct'])].map((l) => l.join(',')).join('\r\n');
    const a = document.createElement('a'), u = URL.createObjectURL(new Blob(['\ufeff' + t], { type: 'text/csv' })); a.href = u; a.download = `${p.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'chart'} scan.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000);
  };
  return <>
    <div className="bar"><span className="inline">From <DateFields when={start} onChange={setFrom} onError={setError} /></span><button className="btn small" onClick={() => setFrom(when.jd)}>Event date</button></div>
    <div className="fields"><Num label="Months" value={o.months} set={(months) => up({ months })} min={1} max={600} /></div>
    <Toggles label="Methods" all={Object.keys(SCANS) as ScanMethod[]} on={o.methods} set={(methods) => up({ methods })} show={(k) => ({ text: SCANS[k], node: k })} />
    <Toggles label="Moving points" all={bodies} on={o.points.filter((k) => bodies.includes(k))} set={(points) => up({ points })} show={glyph} />
    <Toggles label="Natal points" all={natals} on={o.natal.filter((k) => natals.includes(k))} set={(natal) => up({ natal })} show={glyph} />
    <Toggles label="Aspects" all={ASPECT_KEYS} on={o.aspects} set={(aspects) => up({ aspects })} show={glyph} />
    <div className="bar"><Chk label="Progressed and directed angles" on={o.angles} set={(angles) => up({ angles })} /><Chk label="Change of sign (TR, SP)" on={o.signs} set={(signs) => up({ signs })} /><Chk label="Change of natal house (TR, SP)" on={o.houses} set={(houses) => up({ houses })} /><Chk label="Stations (TR, SP)" on={o.stations} set={(stations) => up({ stations })} /></div>
    <div className="bar"><button className="btn primary" disabled={busy} onClick={() => void go()}>{busy ? 'Scanning…' : 'Start scan'}</button><Chk label="Keep earlier results" on={add} set={setAdd} />{res && <><button className="btn small" disabled={!rows.length} onClick={csv}>Download for Excel (CSV)</button><button className="btn small" onClick={() => setRes(null)}>Clear</button></>}</div>
    {error && <p className="err" role="alert">{error}</p>}{res?.notes.map((n) => <p key={n} className="note">{n}</p>)}
    {res && <><div className="fields"><Sel label="Show" value={only} set={setOnly} options={[['all', `Everything (${res.rows.length})`], ...[...new Set(res.rows.map((r) => r.method))].map((m) => [m, SCANS[m]] as const), ['aspect', 'Aspects'], ['sign', 'Changes of sign'], ['house', 'Changes of house'], ['station', 'Stations']]} /><Sel label="Sort by" value={sort} set={(v) => setSort(v as typeof sort)} options={[['jd', 'Date'], ['key', 'Moving point'], ['natal', 'Natal point']]} /></div>
      {!rows.length ? need('Nothing was found.') : <Table head={['Date', 'Method', 'Point', 'Event', 'Natal point', 'Motion', '']} rows={rows.slice(0, max).map((r) => [<button className="link n" onClick={() => p.onGo(r.jd, r.method === 'PD' ? 'TR' : r.method)}>{minute(when, r.jd)}</button>, <span title={SCANS[r.method]}>{r.method}</span>, <Name k={r.key} />, r.kind === 'aspect' ? <Asp type={r.aspect!} /> : what(r), r.natal ? <Name k={r.natal} /> : '', r.kind === 'station' ? '' : r.retro ? 'Retrograde' : 'Direct', r.method === 'TR' && r.kind === 'aspect' && !s.forecast.trConverse && <button className="btn small" onClick={() => setAsk({ key: r.key as BodyKey, aspect: r.aspect!, natal: r.natal!, jd: r.jd })}>Timeline</button>])} />}
      {rows.length > max && <button className="btn small" onClick={() => setMax(max + 1000)}>Show more ({rows.length - max} left)</button>}</>}
    <p className="hint">Dates are the exact moments, in local time at {place(when)}. PD uses the semi-arc method in the zodiac with the Naibod key, towards the Ascendant and Midheaven; more choices are on the Primary tab of the chart.</p>
    {ask && <TimelineDialog {...p} ask={ask} onClose={() => setAsk(null)} />}
  </>;
}

// ---- Transiting midpoints
const MID_THEMES: Record<string, { name: string; pairs: [BodyKey, BodyKey][] }> = {
  love: { name: 'Love', pairs: [['sun', 'moon'], ['venus', 'mars'], ['moon', 'venus'], ['sun', 'venus'], ['venus', 'jupiter'], ['venus', 'uranus']] },
  success: { name: 'Success', pairs: [['sun', 'jupiter'], ['jupiter', 'uranus'], ['jupiter', 'pluto'], ['mars', 'jupiter'], ['sun', 'pluto'], ['venus', 'jupiter']] },
  effort: { name: 'Effort', pairs: [['mars', 'saturn'], ['sun', 'saturn'], ['saturn', 'pluto'], ['mars', 'pluto'], ['saturn', 'uranus'], ['saturn', 'neptune']] },
};
export function MidpointScan(p: V) {
  const { s, when, natal } = p, all: BodyKey[] = s.bodies.filter((k) => k !== 'southNode'), [view, setView] = useKept('mid.view', () => 'love'), [from, setFrom] = useKept('mid.from', () => when.jd), [unit, setUnit] = useKept<Unit>('mid.unit', () => 'day'), [n, setN] = useKept('mid.n', () => 31), [orb, setOrb] = useKept('mid.orb', () => 0.5), [mod, setMod] = useKept('mid.mod', () => '45');
  const [r, setR] = useState<Track | null>(null), [error, setError] = useState(''), [sel, setSel] = useState<{ row: number; col: number } | null>(null), start = { ...when, jd: from }, theme = MID_THEMES[view];
  const pairs = (theme ? theme.pairs : all.filter((k) => k !== view).map((k): [BodyKey, BodyKey] => [view as BodyKey, k])).filter(([a, b]) => all.includes(a) && all.includes(b));
  const body = JSON.stringify({ kind: 'track', when: start, settings: s, unit, every: 1, count: n, points: all });
  useEffect(() => { const c = new AbortController(), t = setTimeout(() => { api<Track>('/api/scan', 'POST', JSON.parse(body), c.signal).then((x) => { setR(x); setError(''); }).catch((e) => { if (e.name !== 'AbortError') setError(msg(e)); }); }, 150); return () => { clearTimeout(t); c.abort(); }; }, [body]);
  const nat = natal.points.filter((x) => x.key !== 'southNode' && x.key !== 'vertex');
  const cell = (row: number, [a, b]: [BodyKey, BodyKey]) => { const x = r!.lon[row][r!.keys.indexOf(a)], y = r!.lon[row][r!.keys.indexOf(b)]; if (x == null || y == null) return { lon: null, hits: [] }; const lon = X.midpoint(x, y); return { lon, hits: nat.flatMap((q) => { const off = X.offMod(q.lon - lon, +mod); return Math.abs(off) <= orb ? [{ key: q.key, orb: Math.abs(off), angle: Math.round(Math.abs(arc(lon, q.lon - off))) }] : []; }).sort((u, v) => u.orb - v.orb) }; };
  const cur = r && sel && sel.row < r.jd.length && sel.col < pairs.length ? { pair: pairs[sel.col], jd: r.jd[sel.row], ...cell(sel.row, pairs[sel.col]) } : null;
  return <>
    <div className="bar"><span className="inline">From <DateFields when={start} onChange={setFrom} onError={setError} /></span><button className="btn small" onClick={() => setFrom(when.jd)}>Event date</button></div>
    <div className="fields"><Sel label="Midpoints" value={view} set={(v) => { setView(v); setSel(null); }} options={[...Object.entries(MID_THEMES).map(([k, v]) => [k, `Theme: ${v.name}`] as const), ...all.map((k) => [k, `With ${pointLabel(k)}`] as const)]} /><Sel label="Step" value={unit} set={(v) => setUnit(v as Unit)} options={STEP_UNITS.map((u) => [u, UNITS[u]] as const)} /><Num label="Rows" value={n} set={setN} min={1} max={400} /><Num label="Orb (°)" value={orb} set={setOrb} min={0.1} max={2} step={0.1} /><Sel label="Aspects" value={mod} set={setMod} options={[['45', 'Multiples of 45°'], ['90', 'Multiples of 90°'], ['180', '0° and 180°']]} /></div>
    {error && <p className="err" role="alert">{error}</p>}
    {cur?.lon != null && <p className="note"><b>{day(when, cur.jd)}</b>, transiting {pointLabel(cur.pair[0])}/{pointLabel(cur.pair[1])} at <Pos lon={cur.lon} />: {cur.hits.length ? cur.hits.map((h) => `${h.angle}° to natal ${pointLabel(h.key)} (orb ${dms(h.orb)})`).join('; ') : 'no natal point within orb'}. <button className="link" onClick={() => p.onGo(cur.jd)}>See the chart</button></p>}
    {!r ? (error ? null : <Load error="" />) : !pairs.length ? need('The planets of this theme are turned off in Preferences.') : <div className="scroll"><table className="grid narrow midscan"><thead><tr><th>Date</th>{pairs.map(([a, b]) => <th key={a + b}><span className="nm" title={`${pointLabel(a)}/${pointLabel(b)}`}><Glyph k={a} size={16} title={pointLabel(a)} />/<Glyph k={b} size={16} title={pointLabel(b)} /></span></th>)}</tr></thead>
      <tbody>{r.jd.map((jd, i) => <tr key={jd}><td className="n">{unit === 'hour' ? minute(when, jd) : day(when, jd)}</td>{pairs.map((q, j) => { const c = cell(i, q), on = sel?.row === i && sel.col === j, own = c.hits.length > 0 && c.hits.every((h) => h.key === q[0] || h.key === q[1]); return <td key={j} className={`${c.hits.length ? (own ? 'own' : 'yes') : ''} ${on ? 'sel' : ''}`}><button aria-label={`${pointLabel(q[0])}/${pointLabel(q[1])}: ${c.hits.map((h) => pointLabel(h.key)).join(', ') || 'none'}`} onClick={() => setSel({ row: i, col: j })}>{c.hits.map((h) => <Glyph key={h.key} k={h.key} size={16} />)}</button></td>; })}</tr>)}</tbody></table></div>}
    <p className="hint">Yellow: the transiting midpoint touches the natal points shown. Grey: it touches only the natal place of one of its own two planets. Click a cell for details. The choice of midpoints in each theme is our own; Mastro does not list its choice in the guide.</p></>;
}

// ---- Forecast curves
type Calc = { run: CurveRun; natal: ChartResult; track: Track; title: string };
const mood = (m: number) => (m > 0.2 ? { t: 'Easy', c: 'asp-N' } : m < -0.2 ? { t: 'Difficult', c: 'asp-D' } : { t: 'Mixed', c: '' });
const Mood = ({ m }: { m: number }) => { const x = mood(m); return <span className={x.c}>{x.t === 'Easy' ? '＋' : x.t === 'Difficult' ? '−' : '±'} {x.t}</span>; };
const span = (r: Pick<CurveRun, 'unit' | 'every' | 'count' | 'from'>) => { try { return step(r.from, r.unit, r.every * (r.count - 1)).jd; } catch { return null; } };
export function Curves(p: V) {
  const { s, when, birth, relocate, chartId } = p;
  const [o, setO] = useKept('curve.o', () => ({ unit: 'day' as Unit, every: 1, count: 366, aspectOrb: 1.32, midpointOrb: 0.35, moon: false })), [from, setFrom] = useKept('curve.from', () => when.jd);
  const [calc, setCalc] = useKept<Calc | null>(`curve.${JSON.stringify([birth, relocate])}`, () => null), [theme, setTheme] = useKept('curve.theme', () => THEMES[0].id), [view, setView] = useKept<'curve' | 'max' | 'time'>('curve.view', () => 'curve');
  const [sets, setSets] = useState<CurveSet[] | null>(null), [name, setName] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState(''), [props, setProps] = useState<CurveSet | null>(null), [sel, setSel] = useState<number | null>(null), [zoom, setZoom] = useState<[number, number][]>([]);
  useEffect(() => { let on = true; setSets(null); if (chartId) api<CurveSet[]>(`/api/curves?chart=${chartId}`).then((r) => on && setSets(r)).catch((e) => on && setError(msg(e))); return () => { on = false; }; }, [chartId]);
  const act = async (f: () => Promise<void>) => { setBusy(true); setError(''); try { await f(); } catch (e) { setError(msg(e)); } finally { setBusy(false); } };
  const start = { ...when, jd: from }, run: CurveRun = { ...o, unit: o.unit as CurveRun['unit'], birth, relocate, settings: s, from: start }, end = span(run);
  const calculate = (r: CurveRun, title: string) => act(async () => { const d = await api<Pick<Calc, 'natal' | 'track'>>('/api/scan', 'POST', { kind: 'curves', run: r }); setCalc({ run: r, title, ...d }); setSel(null); setZoom([]); });
  const list = useMemo(() => (calc ? curves(calc.track, calc.natal.points, calc.run) : []), [calc]), jd = calc?.track.jd ?? [], tops = useMemo(() => list.map((c) => ({ c, p: peaks(c, calc!.track.jd, 5) })), [list, calc]);
  const cur = tops.find((t) => t.c.id === theme), at = calc?.run.from ?? when, fine = calc?.run.unit === 'hour', label = (t: number) => (fine ? minute(at, t) : day(at, t));
  const sig = (x: Settings) => JSON.stringify([x.zodiac, x.ayanamsha, x.houseSystem, x.bodies, x.trueNode, x.trueLilith]), differs = calc && (sig(calc.run.settings) !== sig(s) || JSON.stringify(calc.run.birth) !== JSON.stringify(birth));
  return <>
    <div className="bar"><span className="inline">From <DateFields when={start} onChange={setFrom} onError={setError} /></span><button className="btn small" onClick={() => setFrom(when.jd)}>Event date</button><span>to {end === null ? 'a date out of range' : day(start, end)}</span></div>
    <div className="fields"><Num label="One reading every" value={o.every} set={(every) => setO({ ...o, every })} min={1} max={100} /><Sel label="Unit" value={o.unit} set={(u) => setO({ ...o, unit: u as Unit })} options={STEP_UNITS.map((u) => [u, UNITS[u]] as const)} /><Num label="Number of readings" value={o.count} set={(count) => setO({ ...o, count })} min={2} max={MAX_STEPS} /><Num label="Orb, aspects (°)" value={o.aspectOrb} set={(aspectOrb) => setO({ ...o, aspectOrb })} min={0.1} max={5} step={0.01} /><Num label="Orb, midpoints (°)" value={o.midpointOrb} set={(midpointOrb) => setO({ ...o, midpointOrb })} min={0} max={2} step={0.01} /></div>
    <div className="bar"><button className="btn primary" disabled={busy || end === null} onClick={() => void calculate(run, 'Not saved')}>{busy ? 'Calculating…' : 'Create curves'}</button><Chk label="Include the transiting Moon" on={o.moon} set={(moon) => setO({ ...o, moon })} /></div>
    {error && <p className="err" role="alert">{error}</p>}
    {chartId ? <>
      {calc && calc.title === 'Not saved' && <form className="bar" onSubmit={(e) => { e.preventDefault(); void act(async () => { const n = await api<CurveSet>('/api/curves', 'POST', { chartId, name, run: calc.run }); setSets([n, ...(sets ?? [])]); setCalc({ ...calc, title: n.name }); setName(''); }); }}><input className="grow" aria-label="Description" placeholder="Description, for example Year 2027" maxLength={120} required value={name} onChange={(e) => setName(e.target.value)} /><button className="btn small" disabled={busy}>Save these curves</button></form>}
      {!!sets?.length && <Table head={['Saved curves', 'From', 'To', 'Readings', '']} on={(i) => sets[i].name === calc?.title} rows={sets.map((x) => { const e = span(x.run); return [<button className="link" onClick={() => void calculate(x.run, x.name)} data-raw>{x.name}</button>, <N>{day(x.run.from, x.run.from.jd)}</N>, <N>{e === null ? '–' : day(x.run.from, e)}</N>, <N>{x.run.count}</N>, <span className="acts"><button className="btn small" onClick={() => setProps(x)}>Properties</button><button className="btn small danger" onClick={() => { if (confirm(`Delete the curves "${x.name}"?`)) void act(async () => { await api(`/api/curves/${x.id}`, 'DELETE'); setSets(sets.filter((y) => y.id !== x.id)); }); }}>Delete</button></span>]; })} />}
    </> : <p className="hint">Save this chart to keep its curves.</p>}
    {differs && <p className="note">These curves were made with other birth data or preferences than the chart shown now, so the chart can differ from the curves.</p>}
    {calc && cur && <>
      <div className="bar"><h3 className="grow">{calc.title === 'Not saved' ? 'Curves' : calc.title}: {day(at, jd[0])} to {day(at, jd.at(-1)!)}</h3><div className="seg">{([['curve', 'Curves'], ['max', 'Maximums'], ['time', 'Timeline']] as const).map(([k, v]) => <button key={k} className="btn small" aria-pressed={view === k} onClick={() => setView(k)}>{v}</button>)}</div></div>
      {view !== 'time' && view !== 'max' && <>
        <div className="fields wide"><Sel label="Theme" value={theme} set={(v) => { setTheme(v); }} options={THEMES.map((t) => [t.id, t.name] as const)} /></div>
        <Plot score={cur.c.score} mood={cur.c.mood} jd={jd} label={label} peaks={cur.p} sel={sel} onSel={setSel} zoom={zoom} setZoom={setZoom} name={cur.c.name} />
        <Heat list={list} jd={jd} label={label} theme={theme} sel={sel} range={zoom.at(-1) ?? [0, jd.length - 1]} onPick={(id, i) => { setTheme(id); setSel(i); }} /></>}
      {view === 'max' && <Maximums tops={tops} jd={jd} label={(t) => label(t)} at={at} theme={theme} sel={sel} onPick={(id, i) => { setTheme(id); setSel(i); }} />}
      {view === 'time' && <TimelineOf tops={tops} label={label} onPick={(id, i) => { setTheme(id); setSel(i); }} onGo={(t) => p.onGo(t)} sel={sel} theme={theme} />}
      {sel !== null && sel < jd.length && <Why calc={calc} i={sel} theme={theme} score={cur.c.score[sel]} mood={cur.c.mood[sel]} label={label} onGo={() => p.onGo(jd[sel])} />}
      <p className="hint">The orbs of 1.32° and 0.35° and the reading of peaks come from Mastro's guide. Mastro rates a keyword by how often it occurs and how rare that is among all its texts. We do not use those texts, so our themes, weights and scores are our own and will not match Mastro. Compare a score only with other dates of the same theme, not with another theme. 100 is one exact conjunction by a slow planet between the two leading points of a theme.</p></>}
    {props && <Dialog title={`Properties: ${props.name}`} onClose={() => setProps(null)}><Table narrow head={['Setting', 'Value']} rows={[['Birth data', `${birthDate(props.run.birth)} ${birthTime(props.run.birth)}, ${place(props.run.birth)}`], ['Relocated to', props.run.relocate ? place(props.run.relocate) : 'No'], ['Readings', `${props.run.count}, one every ${props.run.every} ${props.run.unit}${props.run.every > 1 ? 's' : ''}`], ['Orbs', `Aspects ${props.run.aspectOrb}°, midpoints ${props.run.midpointOrb}°`], ['Zodiac', props.run.settings.zodiac], ['Transiting points', props.run.settings.bodies.filter((k) => k !== 'southNode' && (props.run.moon || k !== 'moon')).map(pointLabel).join(', ')], ['Created', day(when, Date.parse(props.createdAt) / 86400000 + 2440587.5)]].map(([a, b]) => [a, <span className="wrap">{b}</span>])} /></Dialog>}
  </>;
}
type Peaks = { c: { id: string; name: string; score: number[]; mood: number[] }; p: ReturnType<typeof peaks> }[];
function Plot({ score, mood: md, jd, label, peaks: ps, sel, onSel, zoom, setZoom, name }: { score: number[]; mood: number[]; jd: number[]; label: (t: number) => string; peaks: ReturnType<typeof peaks>; sel: number | null; onSel: (i: number) => void; zoom: [number, number][]; setZoom: (z: [number, number][]) => void; name: string }) {
  const [box, w] = useWidth(), [hot, setHot] = useState<number | null>(null), [drag, setDrag] = useState<[number, number] | null>(null), H = 230, L = 38, [a, b] = zoom.at(-1) ?? [0, jd.length - 1];
  const raw = Math.max(1, ...score.slice(a, b + 1)), unit = [1, 2, 5, 10, 20, 25, 50, 100, 200].find((u) => raw / u <= 5) ?? 500, top = Math.ceil(raw / unit) * unit, W = w - L - 12, x = (i: number) => L + ((i - a) / Math.max(1, b - a)) * W, y = (v: number) => H - (v / top) * (H - 22);
  const read = (e: React.PointerEvent<SVGSVGElement>) => Math.max(a, Math.min(b, Math.round(a + ((e.clientX - e.currentTarget.getBoundingClientRect().left - L) / W) * (b - a))));
  const idx = Array.from({ length: b - a + 1 }, (_, i) => a + i), line = idx.map((i) => `${x(i).toFixed(1)} ${y(score[i]).toFixed(1)}`).join('L'), nt = Math.max(2, Math.floor(W / 130)), ticks = Array.from({ length: nt }, (_, i) => Math.round(a + ((b - a) * i) / (nt - 1))).filter((v, i, t) => t.indexOf(v) === i);
  const shown = hot ?? sel, tip = shown !== null && shown >= a && shown <= b ? shown : null;
  return <div ref={box}>
    <p className="readout" role="status">{tip !== null ? <><b>{score[tip].toFixed(0)}</b> on {label(jd[tip])} · <Mood m={md[tip]} /></> : <span className="hint">Point at the curve to read it. Click to see the transits of a date. Drag to zoom in.</span>}</p>
    <svg className="plot" width={w} height={H + 20} role="img" aria-label={`${name}: score by date`} tabIndex={0} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); const i = read(e); setDrag([i, i]); }} onPointerMove={(e) => { const i = read(e); setHot(i); if (drag) setDrag([drag[0], i]); }} onPointerLeave={() => setHot(null)} onPointerCancel={() => setDrag(null)}
      onPointerUp={() => { if (!drag) return; const [u, v] = [Math.min(...drag), Math.max(...drag)]; setDrag(null); if (x(v) - x(u) > 12 && v - u >= 2) setZoom([...zoom, [u, v]]); else onSel(drag[1]); }}
      onKeyDown={(e) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); onSel(Math.max(a, Math.min(b, (sel ?? a) + d))); } }}>
      {Array.from({ length: Math.round(top / unit) + 1 }, (_, i) => i * unit).map((v) => <g key={v}><line x1={L} x2={w - 12} y1={y(v)} y2={y(v)} className="rule" /><text x={L - 5} y={y(v)} textAnchor="end" dominantBaseline="central">{v}</text></g>)}
      <path d={`M${x(a)} ${H}L${line}L${x(b)} ${H}Z`} className="area" /><path d={`M${line}`} className="curve" />
      {tip !== null && <line x1={x(tip)} x2={x(tip)} y1={14} y2={H} className="now" />}{sel !== null && sel >= a && sel <= b && <circle cx={x(sel)} cy={y(score[sel])} r={5} className="sel" />}
      {ps.map((k, r) => k.i >= a && k.i <= b && <g key={k.i}><circle cx={x(k.i)} cy={y(k.score)} r={4} className="peak" /><text x={x(k.i)} y={y(k.score) - 10} textAnchor="middle" className="rank">{r + 1}</text></g>)}
      {drag && <rect x={Math.min(x(drag[0]), x(drag[1]))} width={Math.abs(x(drag[1]) - x(drag[0]))} y={14} height={H - 14} className="band" />}
      {ticks.map((i, k) => <text key={i} x={x(i)} y={H + 13} textAnchor={k === 0 ? 'start' : k === ticks.length - 1 ? 'end' : 'middle'}>{label(jd[i])}</text>)}
    </svg>{zoom.length > 0 && <div className="bar"><button className="btn small" onClick={() => setZoom(zoom.slice(0, -1))}>Zoom out</button><button className="btn small" onClick={() => setZoom([])}>Whole period</button></div>}</div>;
}
/** All themes at once: the darker a cell, the higher the score. Long periods are grouped, keeping the highest score of each group. */
function Heat({ list, jd, label, theme, sel, range: [a, b], onPick }: { list: Peaks[number]['c'][]; jd: number[]; label: (t: number) => string; theme: string; sel: number | null; range: [number, number]; onPick: (id: string, i: number) => void }) {
  const [box, w] = useWidth(), L = Math.min(170, w * 0.36), n = Math.min(b - a + 1, Math.floor((w - L) / 7)), h = 18, top = Math.max(1, ...list.flatMap((c) => c.score.slice(a, b + 1)));
  const group = (k: number) => [a + Math.floor((k * (b - a + 1)) / n), a + Math.floor(((k + 1) * (b - a + 1)) / n) - 1], cw = (w - L) / n;
  return <div ref={box}><h3>All themes</h3><svg className="plot heat" width={w} height={list.length * h} role="img" aria-label="Scores of all themes by date">
    {list.map((c, r) => <g key={c.id}><text x={0} y={r * h + h / 2} dominantBaseline="central" className={c.id === theme ? 'rank' : ''}>{c.name.length > L / 6.4 ? `${c.name.slice(0, Math.floor(L / 6.4))}…` : c.name}</text>
      {Array.from({ length: n }, (_, k) => { const [u, v] = group(k); let best = u; for (let i = u; i <= v; i++) if (c.score[i] > c.score[best]) best = i; const on = c.id === theme && sel !== null && sel >= u && sel <= v; return <rect key={k} x={L + k * cw} y={r * h + 1} width={Math.max(1, cw - 1)} height={h - 2} className={on ? 'on' : ''} fillOpacity={0.05 + 0.95 * (c.score[best] / top)} onClick={() => onPick(c.id, best)}><title>{`${c.name}, ${label(jd[best])}: ${c.score[best].toFixed(0)}`}</title></rect>; })}</g>)}
  </svg></div>;
}
function Maximums({ tops, jd, label, at, theme, sel, onPick }: { tops: Peaks; jd: number[]; label: (t: number) => string; at: Moment; theme: string; sel: number | null; onPick: (id: string, i: number) => void }) {
  const [by, setBy] = useState<'theme' | 'score' | 'date'>('theme'), [mark, setMark] = useState<number | null>(null), [near, setNear] = useState(true), [error, setError] = useState(''), ref = mark ?? (sel !== null ? jd[sel] : null);
  const rows = [...tops]; if (by !== 'theme') rows.sort((a, b) => (by === 'score' ? (b.p[0]?.score ?? 0) - (a.p[0]?.score ?? 0) : (a.p[0]?.jd ?? 1e9) - (b.p[0]?.jd ?? 1e9)));
  useEffect(() => setMark(null), [sel]);
  // The closer a date is to the chosen one, the stronger the colour.
  const shade = (t: number) => { if (ref === null) return undefined; const d = Math.abs(t - ref); return d < 0.5 ? 1 : near && d <= 5 ? 0.75 - d * 0.1 : undefined; };
  return <>
    <div className="fields"><Sel label="Sort by" value={by} set={(v) => setBy(v as typeof by)} options={[['theme', 'Theme'], ['score', 'Highest score'], ['date', 'Date of the first maximum']]} /></div>
    <div className="bar"><span className="inline">Highlight <DateFields when={{ ...at, jd: ref ?? jd[0] }} onChange={setMark} onError={setError} /></span><Chk label="Also dates up to 5 days away" on={near} set={setNear} /></div>{error && <p className="err">{error}</p>}
    <div className="scroll"><table className="grid maxima"><thead><tr><th>Theme</th><th>Tone</th>{[1, 2, 3, 4, 5].map((i) => <th key={i}>Rank {i}</th>)}</tr></thead><tbody>{rows.map(({ c, p }) => <tr key={c.id}><td>{c.name}</td><td>{p[0] ? <Mood m={p[0].mood} /> : '–'}</td>{[0, 1, 2, 3, 4].map((i) => { const k = p[i], f = k && shade(k.jd); return <td key={i} className={k && sel === k.i && theme === c.id ? 'sel' : ''} style={f ? { background: `color-mix(in srgb, var(--mark) ${Math.round(f * 100)}%, transparent)` } : undefined}>{k && <button onClick={() => onPick(c.id, k.i)}><N>{label(k.jd)}</N> <b>{k.score.toFixed(0)}</b></button>}</td>; })}</tr>)}</tbody></table></div>
    <p className="hint">The five highest separate peaks of each theme, at least 5 days apart. Mastro's guide advises not to give much weight to a peak outside the first five of a year, and to read a peak as lasting from about 4 days before to 3 days after. That is the guide's own finding and we have not tested it.</p></>;
}
function TimelineOf({ tops, label, onPick, onGo, sel, theme }: { tops: Peaks; label: (t: number) => string; onPick: (id: string, i: number) => void; onGo: (jd: number) => void; sel: number | null; theme: string }) {
  const [n, setN] = useState('3'), all = tops.flatMap(({ c, p }) => p.slice(0, +n).map((k, i) => ({ ...k, id: c.id, name: c.name, rank: i + 1 }))).sort((a, b) => a.jd - b.jd), max = Math.max(1, ...all.map((k) => k.score));
  return <><div className="fields"><Sel label="Ranks" value={n} set={setN} options={[['1', 'First only'], ['3', 'First three'], ['5', 'First five']]} /></div>
    <Table on={(i) => all[i].i === sel && all[i].id === theme} head={['Date', 'Theme', 'Rank', 'Score', 'Tone', '']} rows={all.map((k) => [<N>{label(k.jd)}</N>, <button className="link" onClick={() => onPick(k.id, k.i)}>{k.name}</button>, k.rank, <span className="meter"><i style={{ width: `${(k.score / max) * 90}px` }} /><N>{k.score.toFixed(0)}</N></span>, <Mood m={k.mood} />, <button className="btn small" onClick={() => onGo(k.jd)}>See the chart</button>])} /></>;
}
function Why({ calc, i, theme, score, mood: m, label, onGo }: { calc: Calc; i: number; theme: string; score: number; mood: number; label: (t: number) => string; onGo: () => void }) {
  const t = THEMES.find((x) => x.id === theme)!, rows = factorsAt(calc.track, i, calc.natal.points, calc.run).map((f) => ({ f, v: 100 * f.strength * relevance(f, t.w) })).filter((r) => r.v >= 0.05).sort((a, b) => b.v - a.v);
  return <div className="card sub"><div className="bar"><h3 className="grow">{t.name}, {label(calc.track.jd[i])}: score {score.toFixed(0)}</h3><Mood m={m} /><button className="btn small" onClick={onGo}>See the chart</button></div>
    {rows.length ? <Table head={['Transit', 'Aspect', 'Natal', 'Orb', 'Points', 'Tone']} rows={rows.map(({ f, v }) => [<Name k={f.key} />, f.type ? <Asp type={f.type} /> : `${f.angle}° to midpoint`, f.with ? <span className="nm"><Name k={f.to} />/<Name k={f.with} /></span> : <Name k={f.to} />, <N>{dms(f.orb)}</N>, <N>{v.toFixed(1)}</N>, <Mood m={f.tone} />])} /> : <p className="hint">No transits count for this theme on this date.</p>}</div>;
}
