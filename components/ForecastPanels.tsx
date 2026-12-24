'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/client';
import { dms } from '@/lib/format';
import type { ReturnReport } from '@/lib/astro/forecast';
import { localOf } from '@/lib/astro/moment';
import type { PdOptions, PdRow } from '@/lib/astro/primary';
import type { Found, Query } from '@/lib/astro/search';
import { ASPECTS, ASPECT_KEYS, BODIES, DATED, METHODS, PD_KEYS, PD_METHODS, isDated, pointLabel, type AspectKey, type Birth, type BodyKey, type Method, type Moment, type Place, type PointKey, type Ring, type Settings } from '@/lib/astro/types';
import type { SavedEvent, Setup } from '@/lib/server/store';
import { whenText } from './ForecastBar';
import { Glyph } from './Glyph';
import { Name, Pos } from './Tables';

type Base = { birth: Birth; relocate: Place | null; when: Moment; s: Settings };
const msg = (e: unknown) => (e as Error).message;
const Pick = <K extends string>({ label, value, set, options }: { label: string; value: K; set: (k: K) => void; options: (readonly [K, string])[] }) => <label>{label}<select value={value} onChange={(e) => set(e.target.value as K)}>{options.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>;

const KINDS = { aspect: 'Aspect to a natal point', sign: 'Change of sign', house: 'Natal house cusp', station: 'Station', phase: 'Lunar phase', angle: 'On an angle at the place' } as const;
export function FindDates({ birth, relocate, when, s, rings, onGo }: Base & { rings: Ring[]; onGo: (m: Method, jd: number) => void }) {
  const first = rings.map((r) => r.method).find(isDated) ?? 'TR';
  const [kind, setKind] = useState<keyof typeof KINDS>('aspect'), [method, setMethod] = useState<(typeof DATED)[number]>(first), [key, setKey] = useState<PointKey>('saturn');
  const [aspect, setAspect] = useState<AspectKey>('conjunction'), [natal, setNatal] = useState<PointKey>('sun'), [phase, setPhase] = useState('all'), [station, setStation] = useState('any'), [angle, setAngle] = useState<'asc' | 'dsc' | 'mc' | 'ic'>('asc');
  const [found, setFound] = useState<(Found & { m: Method })[]>([]), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const bodies = s.bodies.map((k) => [k as PointKey, BODIES[k].label] as const), points = [...bodies, ['asc', 'Ascendant'], ['mc', 'Midheaven']] as (readonly [PointKey, string])[];
  const own = kind === 'aspect' || kind === 'sign' || kind === 'house';
  const go = async (dir: 1 | -1, count: number) => {
    const query: Query = kind === 'aspect' ? { kind, method, key, aspect, natal } : kind === 'sign' || kind === 'house' ? { kind, method, key }
      : kind === 'phase' ? { kind, phases: phase === 'all' ? [0, 90, 180, 270] : [Number(phase)] } : kind === 'station' ? { kind, key: station as BodyKey } : { kind, key: (key in BODIES ? key : 'sun') as BodyKey, angle };
    setBusy(true); setError('');
    try {
      const r = await api<Found[]>('/api/search', 'POST', { query, dir, count, birth, relocate, when, settings: s }), m: Method = own ? method : 'TR';
      setFound(r.map((x) => ({ ...x, m })));
      if (count === 1) onGo(m, r[0].jd);
    } catch (e) { setError(msg(e)); setFound([]); } finally { setBusy(false); }
  };
  return (
    <div className="tool">
      <div className="fields">
        <Pick label="Look for" value={kind} set={setKind} options={Object.entries(KINDS) as [keyof typeof KINDS, string][]} />
        {own && <Pick label="Method" value={method} set={setMethod} options={DATED.map((m) => [m, METHODS[m]] as const)} />}
        {(own || kind === 'angle') && <Pick label="Moving point" value={kind === 'angle' && !(key in BODIES) ? 'sun' : key} set={setKey} options={kind === 'angle' ? bodies : points} />}
        {kind === 'aspect' && <><Pick label="Aspect" value={aspect} set={setAspect} options={ASPECT_KEYS.map((k) => [k, ASPECTS[k].label] as const)} /><Pick label="Natal point" value={natal} set={setNatal} options={points} /></>}
        {kind === 'phase' && <Pick label="Phase" value={phase} set={setPhase} options={[['all', 'Any'], ['0', 'New Moon'], ['90', 'First quarter'], ['180', 'Full Moon'], ['270', 'Last quarter']]} />}
        {kind === 'station' && <Pick label="Planet" value={station} set={setStation} options={[['any', 'Any shown'], ...(['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'chiron'] as BodyKey[]).map((k) => [k, BODIES[k].label] as [string, string])]} />}
        {kind === 'angle' && <Pick label="Angle" value={angle} set={setAngle} options={[['asc', 'Ascendant'], ['mc', 'Midheaven'], ['dsc', 'Descendant'], ['ic', 'Imum Coeli']]} />}
      </div>
      <div className="bar"><button className="btn small" disabled={busy} onClick={() => void go(-1, 1)}>◀ Previous</button><button className="btn small primary" disabled={busy} onClick={() => void go(1, 1)}>Next ▶</button>
        <button className="btn small" disabled={busy} onClick={() => void go(-1, 12)}>List last 12</button><button className="btn small" disabled={busy} onClick={() => void go(1, 12)}>List next 12</button></div>
      <p className="hint">Searches from {whenText(when)}. Previous and Next move the wheel to the date found.</p>
      {error && <p className="err" role="alert">{error}</p>}
      {found.length > 0 && <table className="grid"><thead><tr><th>Date (local)</th><th>Event</th></tr></thead><tbody>{found.map((f) => <tr key={f.jd}><td className="n"><button className="link" onClick={() => onGo(f.m, f.jd)}>{whenText({ ...when, jd: f.jd })}</button></td><td>{f.text}</td></tr>)}</tbody></table>}
    </div>
  );
}

const MAIN: AspectKey[] = ['conjunction', 'sextile', 'square', 'trine', 'opposition'];
export function Primary({ birth, relocate, when, s, onGo }: Base & { onGo: (jd: number) => void }) {
  const [o, setO] = useState<PdOptions>({ method: 'semiarc', plane: 'zodiaco', key: 'naibod', converse: false, significators: 'angles', aspects: ['conjunction'], maxAge: 90 });
  const [rows, setRows] = useState<PdRow[] | null>(null), [error, setError] = useState('');
  const up = (p: Partial<PdOptions>) => setO((x) => ({ ...x, ...p })), body = JSON.stringify({ birth, relocate, options: o, settings: s });
  useEffect(() => {
    const c = new AbortController();
    api<PdRow[]>('/api/primary', 'POST', JSON.parse(body), c.signal).then((r) => { setRows(r); setError(''); }).catch((e) => { if (e.name !== 'AbortError') { setError(msg(e)); setRows(null); } });
    return () => c.abort();
  }, [body]);
  const soon = rows?.find((r) => r.jd >= when.jd);
  return (
    <div className="tool">
      <div className="fields">
        <Pick label="Method" value={o.method} set={(method) => up({ method })} options={Object.entries(PD_METHODS) as [PdOptions['method'], string][]} />
        <Pick label="Plane" value={o.plane} set={(plane) => up({ plane })} options={[['zodiaco', 'In zodiaco'], ['mundo', 'In mundo']]} />
        <Pick label="Key" value={o.key} set={(key) => up({ key })} options={Object.entries(PD_KEYS).map(([k, v]) => [k as PdOptions['key'], v.label] as const)} />
        <Pick label="Significators" value={o.significators} set={(significators) => up({ significators })} options={[['angles', 'Angles'], ['all', 'Angles and planets']]} />
        <Pick label="Aspects" value={o.aspects.length > 1 ? 'main' : 'conj'} set={(v) => up({ aspects: v === 'main' ? MAIN : ['conjunction'] })} options={[['conj', 'Conjunction only'], ['main', 'Five main aspects']]} />
        <Pick label="Up to age" value={String(o.maxAge)} set={(v) => up({ maxAge: Number(v) })} options={['30', '60', '90', '120'].map((x) => [x, x] as const)} />
      </div>
      <label className="chk"><input type="checkbox" checked={o.converse} onChange={(e) => up({ converse: e.target.checked })} />Converse</label>
      {error && <p className="err" role="alert">{error}</p>}
      {rows && (rows.length ? <table className="grid"><thead><tr><th>Promissor</th><th>Aspect</th><th>Significator</th><th>Arc</th><th>Age</th><th>Date</th></tr></thead><tbody>{rows.map((r, i) => (
        <tr key={i} className={r === soon ? 'on' : ''} title={r === soon ? 'Next direction after the event date' : undefined}><td><Name k={r.promissor} /></td><td><span className={`nm asp-${ASPECTS[r.aspect].nature}`}><Glyph k={r.aspect} size={14} />{ASPECTS[r.aspect].label}{r.side && ` ${r.side}`}</span></td><td><Name k={r.significator} /></td>
          <td className="n">{dms(r.arc)}</td><td className="n">{r.age.toFixed(2)}</td><td className="n"><button className="link" onClick={() => onGo(r.jd)}>{whenText({ ...when, jd: r.jd }).slice(0, -9)}</button></td></tr>))}</tbody></table> : <p className="empty">No directions up to this age.</p>)}
      <p className="hint">D and S: dexter and sinister aspect of the promissor. In zodiaco uses points without latitude. Compared with Mastro: some mundane aspects with Venus, Saturn and Jupiter fall on other dates, and Mastro's Naibod dates come before Ptolemy's, ours after. The next direction after the event date is outlined.</p>
    </div>
  );
}

export function ReturnPanel({ birth, relocate, when, s, rings, onShow, onGo, onOpen }: Base & { rings: Ring[]; onShow: (r: Ring) => void; onGo: (jd: number) => void; onOpen: (jd: number, name: string) => void }) {
  const active = rings.find((r) => r.method === 'SR');
  const [y, setY] = useState(localOf(when).year), [p, setP] = useState(false), [ref, setRef] = useState<'mc' | 'asc'>('mc'), [pt, setPt] = useState<PointKey>('asc');
  const year = active?.year ?? y, precession = active?.precession ?? p;
  const [r, setR] = useState<ReturnReport | null>(null), [error, setError] = useState('');
  const { jd: _, ...at } = when, body = JSON.stringify({ birth, relocate, year, precession, at, ref, settings: s });
  useEffect(() => {
    const c = new AbortController();
    api<ReturnReport>('/api/return', 'POST', JSON.parse(body), c.signal).then((x) => { setR(x); setError(''); }).catch((e) => { if (e.name !== 'AbortError') setError(msg(e)); });
    return () => c.abort();
  }, [body]);
  const change = (ny: number, np: boolean) => { if (active) onShow({ method: 'SR', year: ny, precession: np }); else { setY(ny); setP(np); } };
  const show = (jd: number) => whenText({ ...when, jd });
  const asc = (label: string, a: NonNullable<ReturnReport['profection']>) => <tr><td>{label}</td><td><Pos lon={a.lon} /></td><td className="c">{a.natalHouse ?? '–'}</td><td>{pointLabel(a.ruler)}{a.modern && ` (${pointLabel(a.modern)})`}</td></tr>;
  const hits = r?.hits.filter((h) => h.a === pt || h.b === pt) ?? [];
  return (
    <div className="tool">
      <div className="bar"><button className="btn small" aria-label="Earlier year" onClick={() => change(year - 1, precession)}>◀</button><b>{year}</b><button className="btn small" aria-label="Later year" onClick={() => change(year + 1, precession)}>▶</button>
        <label className="chk"><input type="checkbox" checked={precession} onChange={(e) => change(year, e.target.checked)} />Precession correction</label>
        {!active && <button className="btn small primary" onClick={() => onShow({ method: 'SR', year, precession })}>Show on the wheel</button>}
        {r && <button className="btn small" onClick={() => onOpen(r.jd, `SR ${year}${precession ? ' (Prec.)' : ''}`)}>Open as a chart</button>}</div>
      {error && <p className="err" role="alert">{error}</p>}
      {r && <>
        <dl><div><dt>Exact</dt><dd>{show(r.jd)}</dd></div><div><dt>Age</dt><dd>{r.age}</dd></div><div><dt>Place</dt><dd>{when.place || 'as set in Places'}</dd></div></dl>
        <table className="grid"><thead><tr><th>Ascendant</th><th>Position</th><th>Natal house</th><th>Ruler</th></tr></thead><tbody>{asc('Solar return', r.sr)}{r.profection && asc('Profection', r.profection)}</tbody></table>
        {r.profection && <p className="hint">Ruler of the year: {pointLabel(r.profection.ruler)}.</p>}
        <h3>Annual directions</h3>
        <p className="hint">Exploratory technique: the return chart is turned evenly by {dms(r.total)} until the next return on {show(r.next)}.</p>
        <div className="fields"><Pick label="Speed taken from" value={ref} set={setRef} options={[['mc', 'Midheaven'], ['asc', 'Ascendant']]} /><Pick label="Contacts of" value={pt} set={setPt} options={[['asc', 'Ascendant'], ['mc', 'Midheaven'], ...s.bodies.map((k) => [k as PointKey, BODIES[k].label] as const)]} /></div>
        <table className="grid"><thead><tr><th>Date</th><th>Turning point</th><th>Meets</th><th>Arc</th></tr></thead><tbody>{hits.map((h, i) => <tr key={i}><td className="n"><button className="link" onClick={() => onGo(h.jd)}>{show(h.jd)}</button></td><td><Name k={h.a} /></td><td><Name k={h.b} /></td><td className="n">{dms(h.arc)}</td></tr>)}</tbody></table>
      </>}
    </div>
  );
}

export function Events({ chartId, setup, onLoad }: { chartId: string | null; setup: Setup; onLoad: (s: Setup) => void }) {
  const [list, setList] = useState<SavedEvent[] | null>(null), [name, setName] = useState(''), [error, setError] = useState('');
  useEffect(() => { let on = true; setList(null); if (chartId) api<SavedEvent[]>(`/api/events?chart=${chartId}`).then((r) => on && setList(r)).catch((e) => on && setError(msg(e))); return () => { on = false; }; }, [chartId]);
  if (!chartId) return <p className="empty">Save this chart first. Events are kept with a saved chart.</p>;
  const act = async (f: () => Promise<void>) => { setError(''); try { await f(); } catch (e) { setError(msg(e)); } };
  return (
    <div className="tool">
      <form className="bar" onSubmit={(e) => { e.preventDefault(); void act(async () => { const n = await api<SavedEvent>('/api/events', 'POST', { chartId, name, setup }); setList((l) => [...(l ?? []), n]); setName(''); }); }}>
        <input className="grow" aria-label="Event name" placeholder="Event name, for example New job" maxLength={120} required value={name} onChange={(e) => setName(e.target.value)} /><button className="btn small primary" disabled={!setup.rings.length}>Save event</button></form>
      <p className="hint">{setup.rings.length ? 'Saves the wheels, date and places shown now.' : 'Choose a method for the middle wheel to save an event.'}</p>
      {error && <p className="err" role="alert">{error}</p>}
      {list?.length === 0 && <p className="empty">No events yet.</p>}
      {!!list?.length && <table className="grid"><thead><tr><th>Event</th><th>Date</th><th>Wheels</th><th /></tr></thead><tbody>{list.map((e) => (
        <tr key={e.id}><td><button className="link" onClick={() => onLoad(e.setup)}>{e.name}</button></td><td className="n">{whenText(e.setup.when)}</td><td>{e.setup.rings.map((r) => r.method + (r.method === 'SR' ? ` ${r.year}` : r.method === 'SY' ? ` ${r.name}` : '')).join(', ')}</td>
          <td><button className="btn small danger" onClick={() => { if (confirm(`Delete the event "${e.name}"?`)) void act(async () => { await api(`/api/events/${e.id}`, 'DELETE'); setList((l) => l!.filter((x) => x.id !== e.id)); }); }}>Delete</button></td></tr>))}</tbody></table>}
    </div>
  );
}
