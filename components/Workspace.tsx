'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/client';
import { birthDate, birthTime, dms, fmtUtc, hms, place } from '@/lib/format';
import { UNITS, jdNow, step, toBirth, type Unit } from '@/lib/astro/moment';
import { AYANAMSHAS, HOUSE_SYSTEMS, isDated, pointLabel, type Birth, type ChartResult, type ForecastResult, type Method, type Moment, type Place, type PointKey, type Ring, type RingResult, type Settings } from '@/lib/astro/types';
import type { ChartDb, Prefs, SavedChart } from '@/lib/server/store';
import { ChartForm, type Draft } from './ChartForm';
import { ForecastBar, placeOf, whenText, zoneText } from './ForecastBar';
import { Events, FindDates, Primary, ReturnPanel } from './ForecastPanels';
import { Library } from './Library';
import { HouseSelect, Preferences, ZodiacSelect } from './Preferences';
import { AspectGrid, AspectList, CrossGrid, CrossList, Houses, Positions, RingHouses, RingPositions } from './Tables';
import { Dialog } from './Dialog';
import { Translate } from './Translate';
import { Tools, hasTool, type Source, type ToolKey } from './Tools';
import { Wheel, type Network } from './Wheel';

const VERSIONS = [{ v: 'v5.0', note: 'Phase 5: interpretation and event questions' }, { v: 'v4.0', note: 'Phase 4: search and curves' }, { v: 'v3.0', note: 'Phase 3: tables and specialist tools' }, { v: 'v2.0', note: 'Phase 2: forecasting' }, { v: 'v1.0', note: 'Phase 1: core charts only' }];
const KEYS = [['?', 'This list'], ['Alt + N', 'New chart'], ['Alt + O', 'Open a chart'], ['Alt + C', 'Chart'], ['Alt + T', 'Tables and tools'], ['Alt + I', 'Keywords and synthesis'], ['Alt + P', 'Preferences'], ['← →', 'Date one step back or forward'], ['↑ ↓', 'Larger or smaller step'], ['H, Shift + H', 'One hour forward or back'], ['M, Shift + M', 'One minute forward or back'], ['N', 'Present moment'], ['Esc', 'Close a window']] as const;
type View = 'chart' | 'tools' | 'library' | 'prefs';
type Tab = 'positions' | 'houses' | 'grid' | 'aspects' | 'find' | 'primary' | 'return' | 'events';
const detail = (r: RingResult) => (r.detail.endsWith(' UTC') ? `${fmtUtc(r.detail.slice(0, -4))} UTC` : r.detail);
const titled = (r: RingResult) => [r.label, detail(r)].filter(Boolean).join(', ');

function sky(): Draft {
  const d = new Date();
  const birth: Birth = { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes(), second: 0, timeKnown: true, calendar: 'auto', timeMode: 'manual', offsetMinutes: 0, secondOccurrence: false, place: 'Greenwich', tz: 'Europe/London', lat: 51.4779, lon: 0 };
  return { id: null, databaseId: '', name: 'Current sky', birth, notes: '', source: '' };
}

export function Workspace({ prefs, databases: dbs0, initial }: { prefs: Prefs; databases: ChartDb[]; initial: SavedChart | null }) {
  const [s, setS] = useState(prefs.settings);
  const [dbs, setDbs] = useState(dbs0);
  const [dbId, setDbId] = useState(initial?.databaseId ?? dbs0.find((d) => !d.hidden)?.id ?? dbs0[0].id);
  const [cur, setCur] = useState<Draft | null>(initial);
  const [recent, setRecent] = useState<Draft[]>(initial ? [initial] : []);
  const [res, setRes] = useState<ForecastResult | null>(null);
  const [rings, setRingList] = useState<Ring[]>([]);
  const [when, setWhen] = useState<Moment | null>(null);
  const [relocate, setRelocate] = useState<Place | null>(null);
  const [unit, setUnit] = useState<Unit>('day');
  const [playing, setPlaying] = useState(0);
  const [version, setVersion] = useState(VERSIONS[0].v);
  const [tool, setTool] = useState<ToolKey>('midpoints');
  const [help, setHelp] = useState(false);
  const forecasting = version !== 'v1.0', level = parseInt(version.slice(1));
  const [network, setNetwork] = useState<Network>('cross');
  const [wheel, setWheel] = useState(0);
  const [found, setFound] = useState('');
  const chart: ChartResult | null = res?.natal ?? null, extra = res?.rings ?? [];
  const [error, setError] = useState('');
  const [view, setView] = useState<View>('chart');
  const [tab, setTab] = useState<Tab>('positions');
  const [form, setForm] = useState<{ draft: Draft | null } | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [deviceDark, setDeviceDark] = useState(false);
  const homeRef = useRef(s.home);
  homeRef.current = s.home;
  const viewRef = useRef(view);
  viewRef.current = view;
  const paper = useRef<SVGSVGElement>(null);
  const dark = s.theme === 'dark' || (s.theme === 'auto' && deviceDark);

  // The clock differs between server and browser, so the default chart is made after mounting.
  useEffect(() => { setCur((c) => c ?? sky()); }, []);
  useEffect(() => {
    const m = matchMedia('(prefers-color-scheme: dark)'), f = () => setDeviceDark(m.matches);
    f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f);
  }, []);
  // Also names the PDF when printing to a file.
  useEffect(() => { document.title = cur ? `${cur.name} - Astrology charts` : 'Astrology charts'; }, [cur]);
  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light'; }, [dark]);

  // Saves preferences shortly after the last change.
  const saved = useRef(JSON.stringify(prefs));
  useEffect(() => {
    const p: Prefs = { settings: s, lastChartId: cur ? cur.id : prefs.lastChartId }, j = JSON.stringify(p);
    if (j === saved.current) return;
    const t = setTimeout(() => { api('/api/settings', 'PUT', p).then(() => { saved.current = j; }).catch((e) => setError(`Preferences were not saved: ${e.message}`)); }, 500);
    return () => clearTimeout(t);
  }, [s, cur, prefs.lastChartId]);

  // The event date starts at the present moment and stays when another chart is opened.
  useEffect(() => { if (cur) setWhen((w) => ({ ...(homeRef.current ?? placeOf(cur.birth)), jd: w?.jd ?? jdNow() })); }, [cur]);
  const live = useRef({ when, unit, rings });
  live.current = { when, unit, rings };
  const move = useCallback((n: number, u = live.current.unit) => {
    const w = live.current.when;
    if (!w) return;
    try { const next = step(w, u, n); if (next.jd < 626000 || next.jd > 2816700) throw new Error('This is the end of the dates that can be calculated'); setWhen(next); setFound(''); } catch (e) { setPlaying(0); setError((e as Error).message); }
  }, []);
  const chooseVersion = (v: string) => {
    setVersion(v); setView('chart');
    if (!hasTool(parseInt(v.slice(1)), tool)) setTool('midpoints');
    if (v === 'v1.0') { setRings([]); setRelocate(null); setTab((x) => (x === 'houses' || x === 'grid' || x === 'aspects' ? x : 'positions')); }
  };
  const now = useCallback(() => { setWhen((w) => w && { ...w, jd: jdNow() }); setFound(''); }, []);
  const setRings = useCallback((r: Ring[]) => { const n = live.current.rings.length; setWheel((w) => (r.length > n ? r.length : Math.min(w, r.length)));
    setRingList(r); setFocus(null); setHover(null); setFound(''); if (!r.some((x) => isDated(x.method))) setPlaying(0); }, []);
  // A dated wheel is needed to see a date: adds one if there is none.
  const goTo = useCallback((m: Method, jd: number) => {
    const { rings: r, when: w } = live.current;
    if (!w) return;
    if (isDated(m) && !r.some((x) => x.method === m)) setRings(r.length < 2 ? [...r, { method: m }] : [r[0], { method: m }]);
    setWhen({ ...w, jd });
  }, [setRings]);

  useEffect(() => {
    if (!cur || !when) return;
    const c = new AbortController(), t = setTimeout(() => {
      api<ForecastResult>('/api/forecast', 'POST', { birth: cur.birth, relocate, rings, when, settings: s }, c.signal).then((r) => { setRes(r); setError(''); }).catch((e) => { if (e.name !== 'AbortError') { setError(e.message); setPlaying(0); } });
    }, 40);
    return () => { clearTimeout(t); c.abort(); };
  }, [cur, s, rings, when, relocate]);
  // Animation: the next step waits for the result of the previous one.
  useEffect(() => { if (!playing || view !== 'chart') return; const t = setTimeout(() => move(playing), 180); return () => clearTimeout(t); }, [playing, res, move, view]);

  const dropped = async (ring: number, key: PointKey, lon: number, back: boolean) => {
    const m = extra[ring].method;
    try {
      const [f] = await api<{ jd: number }[]>('/api/search', 'POST', { query: { kind: 'degree', method: m, key, lon }, dir: back ? -1 : 1, count: 1, birth: cur!.birth, relocate, when, settings: s });
      goTo(m, f.jd); setFound(`${pointLabel(key)} (${m}) reaches this degree on ${whenText({ ...when!, jd: f.jd })}`);
    } catch (e) { setError((e as Error).message); }
  };

  const set = useCallback((p: Partial<Settings>) => setS((x) => ({ ...x, ...p })), []);
  const refreshDbs = useCallback(async () => setDbs(await api<ChartDb[]>('/api/databases')), []);
  const open = useCallback((d: Draft) => {
    setCur(d); setRelocate(null); setPlaying(0); setFound(''); setView('chart'); setFocus(null);
    setRecent((r) => [d, ...r.filter((x) => (d.id ? x.id !== d.id : x.id !== null || x.name !== d.name))].slice(0, 12));
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key === '?' && !e.ctrlKey && !e.metaKey && !el.closest('input,select,textarea,dialog')) { e.preventDefault(); setHelp(true); return; }
      if (!e.altKey && !e.ctrlKey && !e.metaKey && viewRef.current === 'chart' && live.current.rings.some((r) => isDated(r.method)) && !el.closest('input,select,textarea,dialog,[role=tablist]')) {
        const u = Object.keys(UNITS) as Unit[], i = u.indexOf(live.current.unit);
        const act: Record<string, () => void> = {
          ArrowRight: () => move(1), ArrowLeft: () => move(-1), ArrowUp: () => setUnit(u[Math.min(i + 1, u.length - 1)]), ArrowDown: () => setUnit(u[Math.max(i - 1, 0)]),
          KeyH: () => move(e.shiftKey ? -1 : 1, 'hour'), KeyM: () => move(e.shiftKey ? -1 : 1, 'minute'), KeyN: now,
        };
        if (act[e.code]) { e.preventDefault(); act[e.code](); }
        return;
      }
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.code === 'KeyN') { e.preventDefault(); setForm((f) => f ?? { draft: null }); }
      if (e.code === 'KeyO') { e.preventDefault(); setView('library'); }
      if (e.code === 'KeyC') { e.preventDefault(); setView('chart'); }
      if (e.code === 'KeyP') { e.preventDefault(); setView('prefs'); }
      if (e.code === 'KeyT' && level >= 3) { e.preventDefault(); setView('tools'); }
      if (e.code === 'KeyI' && level >= 5) { e.preventDefault(); setTool('interpret'); setView('tools'); }
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [move, now, level]);

  const dated = rings.some((r) => isDated(r.method));
  const method = `${HOUSE_SYSTEMS[s.houseSystem]} houses, ${s.zodiac === 'tropical' ? 'tropical' : `sidereal (${AYANAMSHAS[s.ayanamsha as keyof typeof AYANAMSHAS]})`}`;
  const caption = cur && chart ? [cur.name, `${birthDate(cur.birth)} ${birthTime(cur.birth)}, ${chart.time.offsetLabel}`, relocate ? `Relocated to ${place(relocate)}` : place(cur.birth), ...extra.map((r) => `${titled(r)}`), ...(dated && when ? [`Date: ${whenText(when)} ${zoneText(when)}, ${place(when)}`] : []), method] : [];

  const download = async (kind: 'svg' | 'png') => {
    const xml = new XMLSerializer().serializeToString(paper.current!), blob = new Blob([xml], { type: 'image/svg+xml' });
    const save = (b: Blob) => { const a = document.createElement('a'), u = URL.createObjectURL(b); a.href = u; a.download = `${cur!.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'chart'}.${kind}`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); };
    if (kind === 'svg') return save(blob);
    const img = new Image(), u = URL.createObjectURL(blob), box = paper.current!.viewBox.baseVal, k = 3;
    img.width = box.width * k; img.height = box.height * k; img.src = u;
    try {
      await img.decode();
      const c = document.createElement('canvas'); c.width = box.width * k; c.height = box.height * k;
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => (b ? save(b) : setError('The image could not be created')), 'image/png');
    } catch { setError('The image could not be created'); } finally { URL.revokeObjectURL(u); }
  };

  const sources: Source[] = !cur || !chart || !when ? [] : [
    { label: 'Natal', points: chart.points, cusps: chart.cusps, at: { ...placeOf(cur.birth), ...relocate, jd: chart.time.jdUt } },
    ...extra.map((r, i): Source => {
      const g = rings[i], at = g?.method === 'SY' ? placeOf(g.birth) : r.method === 'TR' || r.method === 'SR' ? placeOf(when as unknown as Birth) : { ...placeOf(cur.birth), ...relocate };
      return { label: r.method + (r.method === 'SY' ? r.label.slice(9) : ''), points: r.points, cusps: r.cusps, at: r.jd === null ? null : { ...at, jd: r.jd } };
    })];
  const show = hover ?? focus, sel = wheel > 0 && wheel <= extra.length ? extra[wheel - 1] : null, shared = { focus: show, onFocus: setFocus };
  const T = (id: Tab, children: string) => <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{children}</button>;
  const nav = (id: View, icon: string, label: string) => <button className={view === id ? 'on' : ''} aria-current={view === id ? 'page' : undefined} onClick={() => setView(id)} title={label}><i>{icon}</i><span>{label}</span></button>;

  return (
    <>
      <div className="app">
        <aside>
          <div className="brand"><i>◎</i><span>Astrology charts</span></div>
          <button className="btn primary new" onClick={() => setForm({ draft: null })} title="New chart (Alt+N)"><i>＋</i><span>New chart</span></button>
          <nav>{nav('chart', '◯', 'Chart')}{level >= 3 && nav('tools', '▦', 'Tables and tools')}{nav('library', '▤', 'Open a chart')}{nav('prefs', '⚙︎', 'Preferences')}</nav>
          <div className="recent"><h4>This session</h4>{recent.map((r, i) => <button key={r.id ?? `u${i}`} className={r === cur ? 'on' : ''} onClick={() => open(r)} title={r.name} data-raw>{r.name}{r.id ? '' : ' *'}</button>)}{!recent.length && <p>Charts you open appear here.</p>}</div>
          <div className="foot"><h4>Version</h4>{VERSIONS.map((v) => <button key={v.v} className={v.v === version ? 'on' : ''} aria-pressed={v.v === version} title={v.note} onClick={() => chooseVersion(v.v)}>{v.v}</button>)}
            <button onClick={() => setHelp(true)} title="Keyboard shortcuts (?)">Shortcuts</button>
            <a href="https://github.com/puneetnarayan/mastro_astrology" target="_blank" rel="noreferrer">Source code (AGPL)</a>
            <button onClick={async () => { await api('/api/auth/logout', 'POST', {}).catch(() => {}); location.href = '/login'; }}>Sign out</button></div>
        </aside>
        <main>
          {error && <p className="err banner" role="alert">{error} <button className="btn small" onClick={() => setError('')}>Dismiss</button></p>}
          {view === 'library' && <><h1>Open a chart</h1><Library databases={dbs} refreshDbs={refreshDbs} dbId={dbId} setDbId={setDbId} onOpen={open} onEdit={(c) => setForm({ draft: c })} onNew={() => setForm({ draft: null })}
            onDeleted={(id) => { setRecent((r) => r.filter((x) => x.id !== id)); if (cur?.id === id) setCur(sky()); }} /></>}
          {view === 'tools' && cur && <><header className="top"><div><h1 data-raw>{cur.name}</h1><p>{birthDate(cur.birth)} {birthTime(cur.birth)} · {place(relocate ?? cur.birth)}{when && <> · event date {whenText(when)}</>}</p></div></header>
            {chart && when && sources.length ? <Tools sources={sources} natal={chart} s={s} dark={dark} when={when} tool={tool} setTool={setTool} level={level} set={set} birth={cur.birth} relocate={relocate} rings={extra} chartId={cur.id} name={cur.name} onGo={(jd, m = 'TR') => { goTo(m, jd); setView('chart'); }} /> : <p className="empty">Calculating…</p>}</>}
          {view === 'prefs' && <><h1>Preferences</h1><Preferences s={s} set={set} /></>}
          {view === 'chart' && cur && <>
            <header className="top">
              <div><h1><span data-raw>{cur.name}</span>{cur.id === null && <small> not saved</small>}</h1>
                <p>{birthDate(cur.birth)} {birthTime(cur.birth)} · {place(cur.birth)}{chart && <> · {chart.time.offsetLabel}</>}</p></div>
              <div className="bar">
                <HouseSelect s={s} set={set} /><ZodiacSelect s={s} set={set} />
                <button className="btn small" aria-pressed={s.showAspects} onClick={() => set({ showAspects: !s.showAspects })}>All aspects</button>
                <button className="btn small" onClick={() => setForm({ draft: cur })}>{cur.id ? 'Edit' : 'Save / edit'}</button>
                <button className="btn small" disabled={!chart} onClick={() => print()}>Print</button>
                <button className="btn small" disabled={!chart} onClick={() => void download('png')}>PNG</button>
                <button className="btn small" disabled={!chart} onClick={() => void download('svg')}>SVG</button>
              </div>
            </header>
            {forecasting && when && <ForecastBar s={s} set={set} birth={cur.birth} rings={rings} setRings={setRings} when={when} setWhen={(w) => { setWhen(w); setFound(''); }} relocate={relocate} setRelocate={setRelocate} unit={unit} setUnit={setUnit} move={move} now={now} playing={playing} setPlaying={setPlaying} dbs={dbs} session={recent} onError={setError} />}
            {chart ? <div className="split">
              <div className="card wheelbox">
                {(extra.length > 0 || relocate) && <div className="legend">{relocate && <p>Natal houses for {place(relocate)}</p>}{extra.map((r, i) => <p key={i} className={`ring${i}`}><b>{r.label}</b> <span>{detail(r)}</span></p>)}
                  {dated && when && <p>{whenText(when)} {zoneText(when)}, {place(when)}{res!.age > 0 && ` · age ${res!.age.toFixed(2)}`}</p>}{found && <p role="status">{found}</p>}
                  {extra.length > 0 && <div className="seg" role="group" aria-label="Aspects drawn">{([['cross', 'Aspects to natal'], ['own', 'Within the wheel'], ['natal', 'Natal only']] as const).map(([k, v]) => <button key={k} className="btn small" aria-pressed={network === k} onClick={() => setNetwork(k)}>{v}</button>)}</div>}</div>}
                <Wheel chart={chart} settings={s} dark={dark} focus={show} onFocus={setFocus} onHover={setHover} rings={extra} network={network} onDrag={dropped} />
                <p className="hint">Point at a planet to see its aspects. Click to keep them; click the background to clear.{dated && ' Drag a planet of the middle or outer wheel to find when it gets there. Arrow keys move the date.'}</p></div>
              <div className="card data">
                <dl><div><dt>UTC</dt><dd>{fmtUtc(chart.time.utc)}</dd></div><div><dt>Julian day</dt><dd>{chart.time.jdUt.toFixed(5)}</dd></div>{chart.cusps && <div><dt>Sidereal time</dt><dd>{hms(chart.siderealTime)}</dd></div>}{chart.ayanamsha !== null && <div><dt>Ayanamsha</dt><dd>{dms(chart.ayanamsha)}</dd></div>}</dl>
                {[...new Set([...chart.warnings, ...extra.flatMap((r) => r.warnings)])].map((w) => <p key={w} className="note">{w}</p>)}
                {extra.length > 0 && <div className="seg" role="group" aria-label="Wheel shown in the tables">{['Natal', ...extra.map((r) => r.method + (r.method === 'SY' ? r.label.slice(9) : ''))].map((n, i) => <button key={i} className="btn small" aria-pressed={(sel ? wheel : 0) === i} onClick={() => setWheel(i)}>{n}</button>)}</div>}
                <div className="tabs" role="tablist">{T('positions', 'Positions')}{T('houses', 'Houses')}{T('grid', 'Aspect grid')}{T('aspects', `Aspects (${(sel?.toNatal ?? chart.aspects).length})`)}{forecasting && <>{T('find', 'Find dates')}{T('primary', 'Primary')}{T('return', 'Solar return')}{T('events', 'Events')}</>}</div>
                <div className="scroll">
                  {tab === 'positions' && (sel ? <RingPositions ring={sel} index={wheel - 1} {...shared} /> : <Positions chart={chart} {...shared} />)}
                  {tab === 'houses' && (sel ? <RingHouses ring={sel} /> : <Houses chart={chart} />)}
                  {tab === 'grid' && (sel ? <CrossGrid ring={sel} index={wheel - 1} chart={chart} {...shared} /> : <AspectGrid chart={chart} {...shared} />)}
                  {tab === 'aspects' && (sel ? <CrossList ring={sel} index={wheel - 1} focus={focus} /> : <AspectList chart={chart} focus={focus?.includes(':') ? null : focus as PointKey | null} />)}
                  {when && tab === 'find' && <FindDates birth={cur.birth} relocate={relocate} when={when} s={s} rings={rings} onGo={goTo} />}
                  {when && tab === 'primary' && <Primary birth={cur.birth} relocate={relocate} when={when} s={s} onGo={(jd) => goTo('TR', jd)} />}
                  {when && tab === 'return' && <ReturnPanel birth={cur.birth} relocate={relocate} when={when} s={s} rings={rings} onGo={(jd) => goTo('TR', jd)}
                    onShow={(r) => setRings(rings.some((x) => x.method === 'SR') ? rings.map((x) => (x.method === 'SR' ? r : x)) : [r, ...rings.slice(0, 1)])}
                    onOpen={(jd, name) => open({ id: null, databaseId: dbId, name: `${cur.name}, ${name}`.slice(0, 120), birth: toBirth({ ...when, jd }), notes: '', source: '' })} />}
                  {when && tab === 'events' && <Events chartId={cur.id} setup={{ rings, when, relocate }} onLoad={(e) => { setRings(e.rings); setWhen(e.when); setRelocate(e.relocate); setPlaying(0); }} />}
                </div>
              </div>
            </div> : !error && <p className="empty">Calculating…</p>}
          </>}
        </main>
      </div>
      {cur && chart && <div className="paper"><Wheel chart={chart} settings={s} dark={false} caption={caption} svgRef={paper} rings={extra} network={network} /><Positions chart={chart} />{chart.cusps && <Houses chart={chart} />}<AspectList chart={chart} />{extra.map((r, i) => <section key={i}><h3>{titled(r)}</h3><RingPositions ring={r} index={i} /><CrossList ring={r} index={i} /></section>)}</div>}
      <Translate lang={s.language} />
      {help && <Dialog title="Keyboard shortcuts" onClose={() => setHelp(false)}><table className="grid narrow"><tbody>{KEYS.map(([k, v]) => <tr key={k}><td><kbd>{k}</kbd></td><td>{v}</td></tr>)}</tbody></table><p className="hint">The keys that change the date work on the chart page, with a dated wheel shown.</p></Dialog>}
      {form && <ChartForm key={form.draft?.id ?? 'new'} draft={form.draft} databases={dbs} defaultDb={dbId} settings={s} onClose={() => setForm(null)}
        onDone={(d, isSaved) => { setForm(null); if (isSaved) { setDbId(d.databaseId); void refreshDbs().catch(() => {}); } open(d); }} />}
    </>
  );
}
