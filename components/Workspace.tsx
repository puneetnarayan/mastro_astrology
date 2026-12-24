'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/client';
import { birthDate, birthTime, dms, fmtUtc, hms, place } from '@/lib/format';
import { AYANAMSHAS, HOUSE_SYSTEMS, type Birth, type ChartResult, type PointKey, type Settings } from '@/lib/astro/types';
import type { ChartDb, Prefs, SavedChart } from '@/lib/server/store';
import { ChartForm, type Draft } from './ChartForm';
import { Library } from './Library';
import { HouseSelect, Preferences, ZodiacSelect } from './Preferences';
import { AspectGrid, AspectList, Houses, Positions } from './Tables';
import { Wheel } from './Wheel';

const VERSIONS = [{ v: 'v1.0', note: 'Phase 1: core charts' }];
type View = 'chart' | 'library' | 'prefs';
type Tab = 'positions' | 'houses' | 'grid' | 'aspects';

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
  const [chart, setChart] = useState<ChartResult | null>(null);
  const [error, setError] = useState('');
  const [view, setView] = useState<View>('chart');
  const [tab, setTab] = useState<Tab>('positions');
  const [form, setForm] = useState<{ draft: Draft | null } | null>(null);
  const [focus, setFocus] = useState<PointKey | null>(null);
  const [hover, setHover] = useState<PointKey | null>(null);
  const [deviceDark, setDeviceDark] = useState(false);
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

  useEffect(() => {
    if (!cur) return;
    const c = new AbortController(), t = setTimeout(() => {
      api<ChartResult>('/api/compute', 'POST', { birth: cur.birth, settings: s }, c.signal).then((r) => { setChart(r); setError(''); }).catch((e) => { if (e.name !== 'AbortError') setError(e.message); });
    }, 60);
    return () => { clearTimeout(t); c.abort(); };
  }, [cur, s]);

  const set = useCallback((p: Partial<Settings>) => setS((x) => ({ ...x, ...p })), []);
  const refreshDbs = useCallback(async () => setDbs(await api<ChartDb[]>('/api/databases')), []);
  const open = useCallback((d: Draft) => {
    setCur(d); setView('chart'); setFocus(null);
    setRecent((r) => [d, ...r.filter((x) => (d.id ? x.id !== d.id : x.id !== null || x.name !== d.name))].slice(0, 12));
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.code === 'KeyN') { e.preventDefault(); setForm((f) => f ?? { draft: null }); }
      if (e.code === 'KeyO') { e.preventDefault(); setView('library'); }
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, []);

  const method = `${HOUSE_SYSTEMS[s.houseSystem]} houses, ${s.zodiac === 'tropical' ? 'tropical' : `sidereal (${AYANAMSHAS[s.ayanamsha as keyof typeof AYANAMSHAS]})`}`;
  const caption = cur && chart ? [cur.name, `${birthDate(cur.birth)} ${birthTime(cur.birth)}, ${chart.time.offsetLabel}`, place(cur.birth), method] : [];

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

  const show = hover ?? focus;
  const T = ({ id, children }: { id: Tab; children: string }) => <button role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{children}</button>;
  const nav = (id: View, icon: string, label: string) => <button className={view === id ? 'on' : ''} aria-current={view === id ? 'page' : undefined} onClick={() => setView(id)} title={label}><i>{icon}</i><span>{label}</span></button>;

  return (
    <>
      <div className="app">
        <aside>
          <div className="brand"><i>◎</i><span>Astrology charts</span></div>
          <button className="btn primary new" onClick={() => setForm({ draft: null })} title="New chart (Alt+N)"><i>＋</i><span>New chart</span></button>
          <nav>{nav('chart', '◯', 'Chart')}{nav('library', '▤', 'Open a chart')}{nav('prefs', '⚙︎', 'Preferences')}</nav>
          <div className="recent"><h4>This session</h4>{recent.map((r, i) => <button key={r.id ?? `u${i}`} className={r === cur ? 'on' : ''} onClick={() => open(r)} title={r.name}>{r.name}{r.id ? '' : ' *'}</button>)}{!recent.length && <p>Charts you open appear here.</p>}</div>
          <div className="foot"><h4>Version</h4>{VERSIONS.map((v, i) => <button key={v.v} className={i === 0 ? 'on' : ''} title={v.note}>{v.v}</button>)}
            <a href="https://github.com/puneetnarayan/mastro_astrology" target="_blank" rel="noreferrer">Source code (AGPL)</a>
            <button onClick={async () => { await api('/api/auth/logout', 'POST', {}).catch(() => {}); location.href = '/login'; }}>Sign out</button></div>
        </aside>
        <main>
          {error && <p className="err banner" role="alert">{error} <button className="btn small" onClick={() => setError('')}>Dismiss</button></p>}
          {view === 'library' && <><h1>Open a chart</h1><Library databases={dbs} refreshDbs={refreshDbs} dbId={dbId} setDbId={setDbId} onOpen={open} onEdit={(c) => setForm({ draft: c })} onNew={() => setForm({ draft: null })}
            onDeleted={(id) => { setRecent((r) => r.filter((x) => x.id !== id)); if (cur?.id === id) setCur(sky()); }} /></>}
          {view === 'prefs' && <><h1>Preferences</h1><Preferences s={s} set={set} /></>}
          {view === 'chart' && cur && <>
            <header className="top">
              <div><h1>{cur.name}{cur.id === null && <small> not saved</small>}</h1>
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
            {chart ? <div className="split">
              <div className="card wheelbox"><Wheel chart={chart} settings={s} dark={dark} focus={show} onFocus={setFocus} onHover={setHover} />
                <p className="hint">Point at a planet to see its aspects. Click to keep them; click the background to clear.</p></div>
              <div className="card data">
                <dl><div><dt>UTC</dt><dd>{fmtUtc(chart.time.utc)}</dd></div><div><dt>Julian day</dt><dd>{chart.time.jdUt.toFixed(5)}</dd></div>{chart.cusps && <div><dt>Sidereal time</dt><dd>{hms(chart.siderealTime)}</dd></div>}{chart.ayanamsha !== null && <div><dt>Ayanamsha</dt><dd>{dms(chart.ayanamsha)}</dd></div>}</dl>
                {chart.warnings.map((w) => <p key={w} className="note">{w}</p>)}
                <div className="tabs" role="tablist"><T id="positions">Positions</T><T id="houses">Houses</T><T id="grid">Aspect grid</T><T id="aspects">{`Aspects (${chart.aspects.length})`}</T></div>
                <div className="scroll">
                  {tab === 'positions' && <Positions chart={chart} focus={show} onFocus={setFocus} />}{tab === 'houses' && <Houses chart={chart} />}
                  {tab === 'grid' && <AspectGrid chart={chart} focus={show} onFocus={setFocus} />}{tab === 'aspects' && <AspectList chart={chart} focus={focus} />}
                </div>
              </div>
            </div> : !error && <p className="empty">Calculating…</p>}
          </>}
        </main>
      </div>
      {cur && chart && <div className="paper"><Wheel chart={chart} settings={s} dark={false} caption={caption} svgRef={paper} /><Positions chart={chart} />{chart.cusps && <Houses chart={chart} />}<AspectList chart={chart} /></div>}
      {form && <ChartForm key={form.draft?.id ?? 'new'} draft={form.draft} databases={dbs} defaultDb={dbId} settings={s} onClose={() => setForm(null)}
        onDone={(d, isSaved) => { setForm(null); if (isSaved) { setDbId(d.databaseId); void refreshDbs().catch(() => {}); } open(d); }} />}
    </>
  );
}
