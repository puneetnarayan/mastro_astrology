'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/client';
import { fmtDate, place as placeText } from '@/lib/format';
import { UNITS, jdFromLocal, localOf, offsetOf, type Unit } from '@/lib/astro/moment';
import { DATED, METHODS, NAIBOD, isDated, type Birth, type Method, type Moment, type Place, type Ring, type Settings } from '@/lib/astro/types';
import type { ChartDb, SavedChart } from '@/lib/server/store';
import type { Draft } from './ChartForm';
import { Dialog } from './Dialog';
import { PlaceInput, cityName } from './PlaceInput';

const p2 = (n: number) => String(n).padStart(2, '0');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const zoneText = (m: Moment) => { const o = offsetOf(m), a = Math.abs(o); return `UTC${o < 0 ? '-' : '+'}${p2(Math.floor(a / 3600))}:${p2(Math.floor((a % 3600) / 60))}`; };
export const whenText = (m: Moment) => { const c = localOf(m); return `${fmtDate(c.year, c.month, c.day)} ${p2(c.hour)}:${p2(c.minute)}:${p2(c.second)}`; };

/** Date and time fields. Typing is applied on Enter or when leaving the fields. */
export function DateFields({ when, onChange, onError }: { when: Moment; onChange: (jd: number) => void; onError: (m: string) => void }) {
  const c = localOf(when), now = { d: p2(c.day), m: String(c.month), y: String(c.year), t: `${p2(c.hour)}:${p2(c.minute)}:${p2(c.second)}` }, key = JSON.stringify(now);
  const [f, setF] = useState(now);
  useEffect(() => { setF(JSON.parse(key)); }, [key]);
  const apply = (g = f) => {
    if (JSON.stringify(g) === key) return;
    const t = /^(\d{1,2})(?::(\d{1,2}))?(?::(\d{1,2}))?$/.exec(g.t.trim()), year = Number(g.y), day = Number(g.d);
    if (!t || +t[1] > 23 || +(t[2] ?? 0) > 59 || +(t[3] ?? 0) > 59) return onError('Enter the time as 14:30 or 14:30:00');
    if (!/^-?\d{1,4}$/.test(g.y.trim()) || Math.abs(year) > 2999) return onError('Enter a year between -2999 and 2999');
    try { onChange(jdFromLocal(when, { year, month: +g.m, day, hour: +t[1], minute: +(t[2] ?? 0), second: +(t[3] ?? 0) })); } catch (e) { onError((e as Error).message); }
  };
  const on = { onBlur: (e: React.FocusEvent) => { if (!(e.relatedTarget as HTMLElement | null)?.closest('.when')) apply(); }, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter') apply(); } };
  return (
    <span className="when">
      <input aria-label="Event day" size={2} value={f.d} onChange={(e) => setF({ ...f, d: e.target.value })} {...on} />
      <select aria-label="Event month" value={f.m} onChange={(e) => { const g = { ...f, m: e.target.value }; setF(g); apply(g); }}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>
      <input aria-label="Event year" size={4} value={f.y} onChange={(e) => setF({ ...f, y: e.target.value })} {...on} />
      <input aria-label="Event time" size={8} value={f.t} onChange={(e) => setF({ ...f, t: e.target.value })} {...on} />
    </span>
  );
}

type Dlg = null | 'options' | 'place' | { slot: number };
type Props = {
  s: Settings; set: (p: Partial<Settings>) => void; birth: Birth; rings: Ring[]; setRings: (r: Ring[]) => void; when: Moment; setWhen: (m: Moment) => void;
  relocate: Place | null; setRelocate: (p: Place | null) => void; unit: Unit; setUnit: (u: Unit) => void; move: (n: number) => void; now: () => void;
  playing: number; setPlaying: (n: number) => void; dbs: ChartDb[]; session: Draft[]; onError: (m: string) => void;
};
export function ForecastBar(p: Props) {
  const { rings, setRings, when, setWhen, relocate, unit } = p;
  const [dlg, setDlg] = useState<Dlg>(null);
  const put = (slot: number, r: Ring | null) => setRings(r ? (slot < rings.length ? rings.map((x, i) => (i === slot ? r : x)) : [...rings, r]) : rings.filter((_, i) => i !== slot));
  const choose = (slot: number, m: string) => {
    if (!m) put(slot, null);
    else if (m === 'SY') setDlg({ slot });
    else if (m === 'SR') put(slot, { method: 'SR', year: localOf(when).year, precession: false });
    else put(slot, { method: m as (typeof DATED)[number] });
  };
  const wheel = (slot: number, label: string) => {
    const r = rings[slot], used = rings.filter((_, i) => i !== slot).map((x) => x.method);
    return (
      <span className="inline">{label}<select aria-label={label} value={r?.method ?? ''} onChange={(e) => choose(slot, e.target.value)}>
        <option value="">None</option>{(Object.keys(METHODS) as Method[]).map((m) => <option key={m} value={m} disabled={isDated(m) && used.includes(m)}>{m} · {METHODS[m]}</option>)}</select>
        {r?.method === 'SY' && <button className="btn small" onClick={() => setDlg({ slot })}>Change chart</button>}
        {r?.method === 'SR' && <span className="when"><button className="btn small" aria-label="Previous return" onClick={() => put(slot, { ...r, year: r.year - 1 })}>◀</button><input type="number" aria-label="Return year" min={-2999} max={2998} value={r.year} onChange={(e) => { const y = Number(e.target.value); if (e.target.value && Number.isInteger(y) && Math.abs(y) < 2999) put(slot, { ...r, year: y }); }} />
          <button className="btn small" aria-label="Next return" onClick={() => put(slot, { ...r, year: r.year + 1 })}>▶</button><span className="chk"><input id={`prec${slot}`} type="checkbox" checked={r.precession} onChange={(e) => put(slot, { ...r, precession: e.target.checked })} /><label htmlFor={`prec${slot}`}>Precession</label></span></span>}
      </span>
    );
  };
  return (
    <div className="fbar">
      {wheel(0, 'Middle wheel')}{rings.length > 0 && wheel(1, 'Outer wheel')}
      {rings.some((r) => isDated(r.method)) && <span className="inline time">
        <DateFields when={when} onChange={(jd) => setWhen({ ...when, jd })} onError={p.onError} />
        <button className="btn small" aria-label={`Back one ${unit}`} title="Left arrow key" onClick={() => p.move(-1)}>◀</button>
        <select aria-label="Time step" title="Up and down arrow keys" value={unit} onChange={(e) => p.setUnit(e.target.value as Unit)}>{Object.entries(UNITS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <button className="btn small" aria-label={`Forward one ${unit}`} title="Right arrow key" onClick={() => p.move(1)}>▶</button>
        <button className="btn small" title="N key" onClick={p.now}>Now</button>
        <button className="btn small" aria-pressed={p.playing < 0} onClick={() => p.setPlaying(p.playing < 0 ? 0 : -1)}>{p.playing < 0 ? 'Stop' : '◀◀ Play'}</button>
        <button className="btn small" aria-pressed={p.playing > 0} onClick={() => p.setPlaying(p.playing > 0 ? 0 : 1)}>{p.playing > 0 ? 'Stop' : 'Play ▶▶'}</button>
      </span>}
      <button className="btn small" aria-pressed={!!relocate} onClick={() => setDlg('place')}>Places</button>
      <button className="btn small" onClick={() => setDlg('options')}>Method options</button>
      {dlg === 'options' && <Dialog title="Method options" onClose={() => setDlg(null)}><div className="prefs one"><MethodOptions s={p.s} set={p.set} /></div></Dialog>}
      {dlg === 'place' && <Places {...p} onClose={() => setDlg(null)} />}
      {dlg && typeof dlg === 'object' && <PickChart dbs={p.dbs} session={p.session} onClose={() => setDlg(null)} onPick={(c) => { put(dlg.slot, { method: 'SY', name: c.name, birth: c.birth }); setDlg(null); }} />}
    </div>
  );
}

export function MethodOptions({ s, set }: { s: Settings; set: (p: Partial<Settings>) => void }) {
  const f = s.forecast, up = (x: Partial<Settings['forecast']>) => set({ forecast: { ...f, ...x } });
  const chk = (k: 'trConverse' | 'spBija' | 'spConverse' | 'saConverse' | 'sdConverse' | 'sdContinuous', label: string, disabled = false) => <label className="chk"><input type="checkbox" disabled={disabled} checked={f[k]} onChange={(e) => up({ [k]: e.target.checked })} />{label}</label>;
  const STEPS: [string, number][] = [['1° a year', 1], ['Naibod, 0°59′8.33″ a year', 59 / 60 + 8.33 / 3600], ['1.618° a year', 1.618]], step = STEPS.findIndex((x) => Math.abs(x[1] - f.sdStep) < 1e-9);
  return (
    <>
      <h3>Transits</h3>{chk('trConverse', 'Converse (date mirrored before birth)')}
      <h3>Secondary progressions</h3>
      <label>Angles<select value={f.spAngles} onChange={(e) => up({ spAngles: e.target.value as typeof f.spAngles })}><option value="arc">Solar arc on the Midheaven</option><option value="naibod">Naibod on the Midheaven</option><option value="sa">Like solar arc (arc added to every angle)</option><option value="361">361° (angles turn once a year)</option></select></label>
      {chk('spBija', 'Sidereal day (Bija, 0.99727)', f.spAngles === '361')}{chk('spConverse', 'Converse')}
      <h3>Solar arc</h3>{chk('saConverse', 'Converse')}
      <h3>Tertiary progressions</h3>
      <label>Movement<select value={f.tpType} onChange={(e) => up({ tpType: Number(e.target.value) as 1 | 2 })}><option value={1}>Type 1: one step for each lunar month</option><option value={2}>Type 2: continuous</option></select></label>
      <label>Angles<select value={f.tpAngles} onChange={(e) => up({ tpAngles: e.target.value as typeof f.tpAngles })}><option value="naibod">Naibod</option><option value="arc">Solar arc</option><option value="361">361° for each progressed day</option></select></label>
      <h3>Symbolic directions</h3>
      <label>Step<select value={step} onChange={(e) => up({ sdStep: +e.target.value < 0 ? 1.5 : STEPS[+e.target.value][1] })}>{STEPS.map((x, i) => <option key={x[0]} value={i}>{x[0]}</option>)}<option value={-1}>Other</option></select></label>
      {step < 0 && <label>Degrees a year<input type="number" min={0.01} max={30} step={0.01} value={+f.sdStep.toFixed(6)} onChange={(e) => { const v = Number(e.target.value); if (v >= 0.01 && v <= 30 && Math.abs(v - NAIBOD) > 1e-9) up({ sdStep: v }); }} /></label>}
      {chk('sdContinuous', 'Continuous (off: one step at each solar return)')}{chk('sdConverse', 'Converse')}
    </>
  );
}

function PlaceRow({ title, value, none, onPick }: { title: string; value: Place; none?: { label: string; on: boolean; pick: () => void }; onPick: (p: Place) => void }) {
  const [text, setText] = useState('');
  return (
    <fieldset className="placerow"><legend>{title}</legend><p data-raw>{placeText(value)}</p>
      <PlaceInput value={text} onType={setText} onPick={(c) => { setText(''); onPick({ place: cityName(c).slice(0, 120), tz: c.tz, lat: c.lat, lon: c.lon }); }} none="No match" />
      {none && !none.on && <button className="btn small" onClick={none.pick}>{none.label}</button>}</fieldset>
  );
}
export const placeOf = (b: Birth): Place => ({ place: b.place, tz: b.tz, lat: b.lat, lon: b.lon });
function Places({ s, set, birth, when, setWhen, relocate, setRelocate, onClose }: Props & { onClose: () => void }) {
  const here = placeOf(when as unknown as Birth), same = (a: Place, b: Place) => a.lat === b.lat && a.lon === b.lon, home = !!s.home && same(s.home, here);
  return (
    <Dialog title="Places" onClose={onClose}>
      <PlaceRow title="Transits and returns" value={here} none={{ label: 'Use the birthplace', on: same(here, birth), pick: () => setWhen({ ...placeOf(birth), jd: when.jd }) }} onPick={(p) => setWhen({ ...p, jd: when.jd })} />
      <label className="chk"><input type="checkbox" checked={home} onChange={(e) => set({ home: e.target.checked ? here : null })} />Use this place for every chart</label>
      <PlaceRow title="Relocate the natal chart" value={relocate ?? placeOf(birth)} none={{ label: 'Back to the birthplace', on: !relocate, pick: () => setRelocate(null) }} onPick={setRelocate} />
      <p className="hint">Relocation keeps the planets and recalculates the natal houses and angles for the new place.</p>
    </Dialog>
  );
}

function PickChart({ dbs, session, onPick, onClose }: { dbs: ChartDb[]; session: Draft[]; onPick: (c: { name: string; birth: Birth }) => void; onClose: () => void }) {
  const [db, setDb] = useState(dbs.find((d) => d.count > 0)?.id ?? dbs[0].id), [q, setQ] = useState(''), [list, setList] = useState<SavedChart[] | null>(null), [error, setError] = useState('');
  useEffect(() => { let on = true; setList(null); api<SavedChart[]>(`/api/charts?database=${db}`).then((r) => on && setList(r)).catch((e) => on && setError(e.message)); return () => { on = false; }; }, [db]);
  const row = (c: Draft, i: number) => <li key={c.id ?? `s${i}`}><button className="link" onClick={() => onPick(c)} data-raw>{c.name}</button> <small>{fmtDate(c.birth.year, c.birth.month, c.birth.day)}</small></li>;
  const shown = list?.filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Dialog title="Compare with a chart" onClose={onClose}>
      <div className="bar"><select aria-label="Database" value={db} onChange={(e) => setDb(e.target.value)}>{dbs.map((d) => <option key={d.id} value={d.id} data-raw>{d.name} ({d.count})</option>)}</select><input className="grow" aria-label="Filter by name" placeholder="Filter by name" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {error && <p className="err">{error}</p>}
      <ul className="picks">{shown?.map(row)}</ul>{shown?.length === 0 && <p className="empty">No charts here.</p>}
      {session.some((c) => !c.id) && <><h3>Not saved, from this session</h3><ul className="picks">{session.filter((c) => !c.id).map(row)}</ul></>}
    </Dialog>
  );
}
