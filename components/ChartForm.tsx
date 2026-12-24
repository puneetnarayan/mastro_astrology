'use client';
import { useEffect, useRef, useState } from 'react';
import { api, parseCoord } from '@/lib/client';
import { coord, fmtUtc } from '@/lib/format';
import type { ChartResult, Birth, Settings } from '@/lib/astro/types';
import type { ChartDb, SavedChart } from '@/lib/server/store';
import type { City } from '@/lib/server/cities';
import { Dialog } from './Dialog';

export type Draft = Omit<SavedChart, 'id'> & { id: string | null };
type F = {
  name: string; day: string; month: string; year: string; hour: string; minute: string; second: string; timeKnown: boolean; calendar: Birth['calendar'];
  timeMode: Birth['timeMode']; offset: string; second2: boolean; place: string; tz: string; lat: string; lon: string; databaseId: string; notes: string; source: string;
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function fromDraft(d: Draft | null, db: string): F {
  if (!d) return { name: '', day: '', month: '1', year: '', hour: '', minute: '', second: '0', timeKnown: true, calendar: 'auto', timeMode: 'zone', offset: '+00:00', second2: false, place: '', tz: '', lat: '', lon: '', databaseId: db, notes: '', source: '' };
  const b = d.birth, o = Math.abs(b.offsetMinutes);
  return {
    name: d.name, day: `${b.day}`, month: `${b.month}`, year: `${b.year}`, hour: `${b.hour}`, minute: `${b.minute}`, second: `${b.second}`, timeKnown: b.timeKnown, calendar: b.calendar, timeMode: b.timeMode,
    offset: `${b.offsetMinutes < 0 ? '-' : '+'}${String(Math.floor(o / 60)).padStart(2, '0')}:${String(Math.round(o % 60)).padStart(2, '0')}`, second2: b.secondOccurrence, place: b.place, tz: b.tz,
    lat: coord(b.lat, 'N', 'S'), lon: coord(b.lon, 'E', 'W'), databaseId: d.databaseId || db, notes: d.notes, source: d.source,
  };
}

/** Returns birth data, or a message saying what is missing. `keep` preserves exact coordinates the user did not retype. */
function toBirth(f: F, keep: { lat: string; lon: string; latV: number; lonV: number } | null): Birth | string {
  const n = (s: string, lo: number, hi: number) => (/^-?\d+$/.test(s.trim()) && +s >= lo && +s <= hi ? +s : null);
  const day = n(f.day, 1, 31), year = n(f.year, -2999, 2999);
  if (day === null || year === null) return 'Enter the date';
  const hour = f.timeKnown ? n(f.hour, 0, 23) : 12, minute = f.timeKnown ? n(f.minute, 0, 59) : 0, second = f.timeKnown ? n(f.second || '0', 0, 59) : 0;
  if (hour === null || minute === null || second === null) return 'Enter the time in 24-hour format, or tick "Time unknown"';
  const lat = keep && f.lat === keep.lat ? keep.latV : parseCoord(f.lat, 'lat'), lon = keep && f.lon === keep.lon ? keep.lonV : parseCoord(f.lon, 'lon');
  if (lat === null || lon === null) return f.lat || f.lon ? 'Check the coordinates (for example 28n39 or 28.65)' : 'Choose a place, or enter coordinates';
  let offsetMinutes = 0;
  if (f.timeMode === 'manual') {
    const m = /^([+-]?)(\d{1,2}):?(\d{2})?$/.exec(f.offset.trim());
    if (!m || +m[2] > 15 || +(m[3] ?? 0) > 59) return 'Enter the time difference as +05:30 or -05:00';
    offsetMinutes = (+m[2] * 60 + +(m[3] ?? 0)) * (m[1] === '-' ? -1 : 1);
  }
  return { year, month: +f.month, day, hour, minute, second, timeKnown: f.timeKnown, calendar: f.calendar, timeMode: f.timeMode, offsetMinutes, secondOccurrence: f.second2, place: f.place.trim(), tz: f.tz, lat, lon };
}

export function ChartForm({ draft, databases, defaultDb, settings, onClose, onDone }: {
  draft: Draft | null; databases: ChartDb[]; defaultDb: string; settings: Settings; onClose: () => void; onDone: (d: Draft, saved: boolean) => void;
}) {
  const [f, setF] = useState(() => fromDraft(draft, defaultDb));
  const [exact, setExact] = useState(() => (draft ? { lat: coord(draft.birth.lat, 'N', 'S'), lon: coord(draft.birth.lon, 'E', 'W'), latV: draft.birth.lat, lonV: draft.birth.lon } : null));
  const [cities, setCities] = useState<City[] | null>(null);
  const [active, setActive] = useState(0);
  const [info, setInfo] = useState<{ ok?: ChartResult; error?: string }>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const typed = useRef(false);
  const set = <K extends keyof F>(k: K, v: F[K]) => setF((x) => ({ ...x, [k]: v }));
  const txt = (k: 'day' | 'year' | 'hour' | 'minute' | 'second' | 'name' | 'lat' | 'lon' | 'offset' | 'source') => ({ value: f[k], onChange: (e: { target: { value: string } }) => set(k, e.target.value) });

  useEffect(() => {
    if (!typed.current || f.place.trim().length < 2) { setCities(null); return; }
    const c = new AbortController(), t = setTimeout(() => {
      api<City[]>(`/api/cities?q=${encodeURIComponent(f.place)}`, 'GET', undefined, c.signal).then((r) => { setCities(r); setActive(0); }).catch(() => {});
    }, 180);
    return () => { clearTimeout(t); c.abort(); };
  }, [f.place]);

  const parsed = toBirth(f, exact), key = JSON.stringify(parsed);
  useEffect(() => {
    setInfo({});
    const b = JSON.parse(key) as Birth | string;
    if (typeof b === 'string') return;
    const c = new AbortController(), t = setTimeout(() => {
      api<ChartResult>('/api/compute', 'POST', { birth: b, settings: { ...settings, bodies: [] } }, c.signal).then((ok) => setInfo({ ok })).catch((e) => { if (e.name !== 'AbortError') setInfo({ error: e.message }); });
    }, 250);
    return () => { clearTimeout(t); c.abort(); };
  }, [key, settings]);

  const pick = (c: City) => {
    typed.current = false; setCities(null);
    const lat = coord(c.lat, 'N', 'S'), lon = coord(c.lon, 'E', 'W');
    setExact({ lat, lon, latV: c.lat, lonV: c.lon });
    setF((x) => ({ ...x, place: [c.name, c.region, c.country].filter(Boolean).join(', '), tz: c.tz, lat, lon }));
  };
  const now = () => {
    const d = new Date();
    setF((x) => ({ ...x, name: x.name || 'Now', day: `${d.getUTCDate()}`, month: `${d.getUTCMonth() + 1}`, year: `${d.getUTCFullYear()}`, hour: `${d.getUTCHours()}`, minute: `${d.getUTCMinutes()}`, second: `${d.getUTCSeconds()}`, timeKnown: true, calendar: 'auto', timeMode: 'manual', offset: '+00:00' }));
  };
  const submit = async (save: boolean) => {
    setError('');
    if (typeof parsed === 'string') return setError(parsed);
    if (info.error) return setError(info.error);
    if (save && !f.name.trim()) return setError('Enter a name');
    const d = { databaseId: f.databaseId, name: f.name.trim() || 'Untitled', birth: parsed, notes: f.notes, source: f.source };
    if (!save) return onDone({ ...d, id: null }, false);
    setBusy(true);
    try { onDone(await api<SavedChart>(draft?.id ? `/api/charts/${draft.id}` : '/api/charts', draft?.id ? 'PUT' : 'POST', d), true); } catch (e) { setError((e as Error).message); setBusy(false); }
  };

  return (
    <Dialog title={draft?.id ? 'Edit chart' : 'New chart'} onClose={onClose}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); void submit(true); }}>
        <label className="wide">Name<input autoFocus maxLength={120} {...txt('name')} /></label>
        <fieldset><legend>Date</legend>
          <input aria-label="Day" placeholder="DD" inputMode="numeric" size={2} {...txt('day')} />
          <select aria-label="Month" value={f.month} onChange={(e) => set('month', e.target.value)}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>
          <input aria-label="Year" placeholder="YYYY" size={5} {...txt('year')} />
          <select aria-label="Calendar" value={f.calendar} onChange={(e) => set('calendar', e.target.value as F['calendar'])}><option value="auto">Calendar: automatic</option><option value="gregorian">Gregorian</option><option value="julian">Julian</option></select>
          <button type="button" className="btn small" onClick={now}>Now</button>
        </fieldset>
        <fieldset><legend>Time (24 h)</legend>
          <input aria-label="Hour" placeholder="HH" inputMode="numeric" size={2} disabled={!f.timeKnown} {...txt('hour')} />:
          <input aria-label="Minute" placeholder="MM" inputMode="numeric" size={2} disabled={!f.timeKnown} {...txt('minute')} />:
          <input aria-label="Second" placeholder="SS" inputMode="numeric" size={2} disabled={!f.timeKnown} {...txt('second')} />
          <label className="chk"><input type="checkbox" checked={!f.timeKnown} onChange={(e) => set('timeKnown', !e.target.checked)} />Time unknown</label>
        </fieldset>
        <div className="wide combo">
          <label>Place<input role="combobox" aria-expanded={!!cities} aria-controls="cities" autoComplete="off" placeholder="Type a city, for example Springfield, IL" maxLength={120} value={f.place}
            onChange={(e) => { typed.current = true; set('place', e.target.value); }}
            onKeyDown={(e) => {
              if (!cities?.length) return;
              if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => (a + 1) % cities.length); }
              if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (a + cities.length - 1) % cities.length); }
              if (e.key === 'Enter') { e.preventDefault(); pick(cities[active]); }
              if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setCities(null); }
            }} /></label>
          {cities && <ul id="cities" role="listbox">{cities.length === 0 && <li className="none">No match. You can type the coordinates below.</li>}
            {cities.map((c, i) => <li key={i} role="option" aria-selected={i === active} onMouseDown={(e) => { e.preventDefault(); pick(c); }}><b>{c.name}</b> {[c.region, c.country].filter(Boolean).join(', ')}<small>{coord(c.lat, 'N', 'S')} {coord(c.lon, 'E', 'W')}</small></li>)}</ul>}
        </div>
        <label>Latitude<input placeholder="28n39" {...txt('lat')} /></label>
        <label>Longitude<input placeholder="77e14" {...txt('lon')} /></label>
        <label>Time difference<select value={f.timeMode} onChange={(e) => set('timeMode', e.target.value as F['timeMode'])}>
          <option value="zone">Automatic{f.tz ? ` (${f.tz})` : ''}</option><option value="manual">Enter manually</option><option value="lmt">Local mean time (LMT)</option><option value="lat">Local apparent time (LAT)</option></select></label>
        {f.timeMode === 'manual' ? <label>From UTC (east is +)<input {...txt('offset')} /></label> : <span />}
        <div className={`wide note ${info.error ? 'bad' : ''}`} aria-live="polite">
          {typeof parsed === 'string' ? parsed : info.error ?? (info.ok ? <>{info.ok.time.offsetLabel} · {fmtUtc(info.ok.time.utc)} UTC{info.ok.time.calendar === 'julian' ? ' (Julian calendar)' : ''}{info.ok.warnings.map((w) => <div key={w}>{w}</div>)}</> : 'Checking…')}
          {(info.ok?.time.ambiguous || f.second2) && <label className="chk"><input type="checkbox" checked={f.second2} onChange={(e) => set('second2', e.target.checked)} />Use the second occurrence</label>}
        </div>
        <label>Database<select value={f.databaseId} onChange={(e) => set('databaseId', e.target.value)}>{databases.filter((d) => !d.hidden || d.id === f.databaseId).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <label>Source of data<input maxLength={500} placeholder="Birth certificate, link…" {...txt('source')} /></label>
        <label className="wide">Notes<textarea rows={2} value={f.notes} onChange={(e) => set('notes', e.target.value)} /></label>
        {error && <p className="wide err" role="alert">{error}</p>}
        <div className="wide actions"><button type="button" className="btn" onClick={onClose}>Cancel</button>
          {!draft?.id && <button type="button" className="btn" onClick={() => void submit(false)}>Show without saving</button>}
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></div>
      </form>
    </Dialog>
  );
}
