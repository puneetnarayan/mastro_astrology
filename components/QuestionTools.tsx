'use client';
import { useEffect, useState } from 'react';
import { QUESTIONS, QUESTION_KEYS, type Answer, type Check, type CheckSide, type QuestionKey, type Reading, type Tone } from '@/lib/astro/questions';
import { jdFromLocal } from '@/lib/astro/moment';
import { type Moment } from '@/lib/astro/types';
import { api } from '@/lib/client';
import { MONTHS, fmtDate } from '@/lib/format';
import type { LifeEvent } from '@/lib/server/store';
import { DateFields, whenText } from './ForecastBar';
import { N, Num, Sel, Table, need, useKept } from './ToolParts';
import type { V } from './Tools';

const NO_TIME = 'This needs a birth time.', OPTIONS = QUESTION_KEYS.map((k) => [k, QUESTIONS[k].label] as const), msg = (e: unknown) => (e as Error).message;
const day = (m: Moment, jd: number) => whenText({ ...m, jd }).slice(0, -9), pct = (x: number) => (x < 0.001 ? 'under 0.1%' : `${(x * 100).toFixed(x < 0.1 ? 1 : 0)}%`);
const Tone = ({ t }: { t: number }) => <span className={t > 0 ? 'asp-N' : t < 0 ? 'asp-D' : ''}>{t > 0 ? '＋ Easy' : t < 0 ? '− Difficult' : '± Mixed'}</span>;
const sign = (t: Tone) => (t > 0 ? <span className="asp-N">＋</span> : t < 0 ? <span className="asp-D">−</span> : '±');

export function AskEvent({ s, when, birth, relocate, first, onGo }: V) {
  const [q, setQ] = useKept<QuestionKey>('ask.q', () => 'marriage'), [from, setFrom] = useKept('ask.from', () => when.jd), [years, setYears] = useKept('ask.years', () => 5), [margin, setMargin] = useKept('ask.margin', () => 5);
  const key = JSON.stringify({ birth, relocate, settings: s, question: q, from, years, margin }), [res, setRes] = useKept<{ key: string; a: Answer } | null>('ask.res', () => null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  if (!first.cusps) return need(NO_TIME);
  const start = { ...when, jd: from }, run = async () => { setBusy(true); setError(''); try { setRes({ key, a: await api<Answer>('/api/question', 'POST', { kind: 'ask', ...JSON.parse(key) }) }); } catch (e) { setError(msg(e)); } finally { setBusy(false); } };
  const a = res?.key === key ? res.a : null;
  return <>
    <div className="bar"><span className="inline">From <DateFields when={start} onChange={setFrom} onError={setError} /></span><button className="btn small" onClick={() => setFrom(when.jd)}>Event date</button></div>
    <div className="fields asks"><Sel label="Question: when could this happen?" value={q} set={(v) => setQ(v as QuestionKey)} options={OPTIONS} /><Num label="Years to search" value={years} set={setYears} min={1} max={20} /><Num label="Birth time may be off by (minutes)" value={margin} set={setMargin} min={0} max={60} /></div>
    <div className="bar"><button className="btn primary" disabled={busy} onClick={() => void run()}>{busy ? 'Calculating…' : 'Find periods'}</button></div>
    {error && <p className="err" role="alert">{error}</p>}
    {!a && !busy && <p className="empty">Choose a question and select Find periods.</p>}
    {a && <><p className="note">This applies traditional astrological rules. There is no reliable scientific evidence that they predict events, so do not base decisions on these dates. Use Life event check to see how the rules do on this person's own past.</p>
      <Read title="Western" r={a.western} at={start} margin={margin} onGo={onGo} /><Read title="Vedic" r={a.vedic} at={start} margin={margin} onGo={onGo} />
      <p className="hint">A period is listed when at least two methods agree more than just before and after. Periods are ranked by how many methods agree, then by how rare that combination is between the ages of 18 and 80. Dates are accurate to about 3 days. Fast factors only narrow a period. Western uses the tropical zodiac and your house system; Vedic uses {s.zodiac === 'sidereal' ? 'your ayanamsha' : 'the Lahiri ayanamsha'} and whole signs from the Lagna. The rules follow tradition, but which ones to use, and their orbs, are our own choice.</p></>}
  </>;
}
function Read({ title, r, at, margin, onGo }: { title: string; r: Reading; at: Moment; margin: number; onGo: (jd: number) => void }) {
  const [sel, setSel] = useState(0), w = r.windows[sel], sum = r.condition.reduce((t, c) => t + c.tone, 0);
  return <section className="card sub"><h3>{title}</h3>
    <Steps r={r} at={at} on={w && [w.from, w.to]} />
    {r.windows.length ? <Table on={(i) => i === sel} head={['Period', 'Methods', 'How often in life', 'Tone', ...(margin ? ['Birth time'] : []), '']} rows={r.windows.map((x, i) => [
      <button className="link" onClick={() => setSel(i)}><N>{day(at, x.from)}{day(at, x.to) !== day(at, x.from) && ` to ${day(at, x.to)}`}</N></button>, `${x.count} of ${r.names.length}`, <N>{pct(x.share)}</N>, <Tone t={x.tone} />,
      ...(margin ? [x.holds === x.tried ? 'Holds' : x.holds ? 'Uncertain' : 'Does not hold'] : []), <button className="btn small" onClick={() => onGo(x.best)}>See the chart</button>])} /> : <p className="empty">No period in which at least two methods agree.</p>}
    {w && <div className="two"><div><h4>Why, on {day(at, w.best)}</h4><ul className="why">{w.reasons.map((x, i) => <li key={i}>{sign(x.tone)} <b>{r.names[x.layer]}</b>: {x.text}</li>)}</ul></div>
      <div><h4>Dates within the period</h4>{w.triggers.length ? <ul className="why">{w.triggers.slice(0, 8).map((t, i) => <li key={i}><N>{day(at, t.jd)}{t.to && ` to ${day(at, t.to)}`}</N> {t.text}</li>)}{w.triggers.length > 8 && <li>and {w.triggers.length - 8} more</li>}</ul> : <p className="hint">No fast factor falls in this period.</p>}</div></div>}
    <h4>Birth chart: {sum > 1 ? 'supports this' : sum < -1 ? 'shows obstacles' : 'mixed'}</h4>
    {r.condition.length ? <ul className="why">{r.condition.map((c, i) => <li key={i}>{sign(c.tone)} {c.text}</li>)}</ul> : <p className="hint">Nothing marked for or against. Ruler: {r.ruler}.</p>}
    <p className="hint">Shown for judgement; it does not change the ranking. How often each method applies in this life: {r.names.map((n, i) => `${n} ${pct(r.base[i])}`).join(', ')}.</p>
  </section>;
}
function Steps({ r, at, on }: { r: Reading; at: Moment; on?: [number, number] }) {
  const W = 1000, H = 54, a = r.strip[0].jd, b = r.strip.at(-1)!.jd, x = (jd: number) => ((jd - a) / (b - a)) * W, y = (n: number) => H - (n / r.names.length) * (H - 4);
  const d = r.strip.map((p, i) => (i ? `H${x(p.jd).toFixed(1)}V${y(p.n).toFixed(1)}` : `M0 ${y(p.n).toFixed(1)}`)).join('');
  return <figure className="steps"><svg className="plot" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Number of methods that agree, by date">{on && <rect x={x(on[0])} width={Math.max(3, x(on[1]) - x(on[0]))} y={0} height={H} className="band" />}<path d={`${d}V${H}H0Z`} className="area" /><path d={d} className="curve" vectorEffect="non-scaling-stroke" /></svg>
    <figcaption><span>{day(at, a)}</span><span>Methods that agree, 0 to {r.names.length}</span><span>{day(at, b)}</span></figcaption></figure>;
}

const BLANK = { d: '', m: '1', y: '' };
const iso = (d: string) => { const [y, m, x] = d.split('-').map(Number); return { y, m, x }; };
export function LifeCheck({ s, birth, relocate, first, chartId, when, onGo }: V) {
  const [list, setList] = useState<LifeEvent[] | null>(null), [q, setQ] = useState<QuestionKey>('marriage'), [date, setDate] = useState(BLANK), [note, setNote] = useState(''), [res, setRes] = useState<{ key: string; c: Check } | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  useEffect(() => { let on = true; setList(null); if (chartId) api<LifeEvent[]>(`/api/life?chart=${chartId}`).then((r) => on && setList(r)).catch((e) => on && setError(msg(e))); return () => { on = false; }; }, [chartId]);
  if (!first.cusps) return need(NO_TIME);
  if (!chartId) return need('Save this chart first. Life events are kept with a saved chart.');
  const act = async (f: () => Promise<void>) => { setBusy(true); setError(''); try { await f(); } catch (e) { setError(msg(e)); } finally { setBusy(false); } };
  // Noon at the birthplace: the hour of an event is seldom known and makes little difference to these methods.
  const at = { ...when, place: birth.place, tz: birth.tz, lat: birth.lat, lon: birth.lon }, noon = (d: string) => { const { y, m, x } = iso(d); return jdFromLocal(at, { year: y, month: m, day: x, hour: 12, minute: 0, second: 0 }); };
  const key = JSON.stringify([birth, relocate, s, list?.map((e) => [e.id, e.question, e.date])]), c = res?.key === key ? res.c : null;
  return <>
    <form className="fields asks" onSubmit={(e) => { e.preventDefault(); void act(async () => { const n = await api<LifeEvent>('/api/life', 'POST', { chartId, question: q, date: `${date.y}-${date.m.padStart(2, '0')}-${date.d.padStart(2, '0')}`, note }); setList([...(list ?? []), n].sort((a, b) => a.date.localeCompare(b.date))); setDate(BLANK); setNote(''); }); }}>
      <Sel label="What happened" value={q} set={(v) => setQ(v as QuestionKey)} options={OPTIONS} /><label>Exact date<span className="dmy"><input aria-label="Day" type="number" min={1} max={31} required placeholder="DD" value={date.d} onChange={(e) => setDate({ ...date, d: e.target.value })} /><select aria-label="Month" value={date.m} onChange={(e) => setDate({ ...date, m: e.target.value })}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select><input aria-label="Year" type="number" min={1000} max={2399} required placeholder="YYYY" value={date.y} onChange={(e) => setDate({ ...date, y: e.target.value })} /></span></label><label>Note<input maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></label><button className="btn" disabled={busy}>Add event</button></form>
    <p className="hint">Add only dates you are sure of, and enter all you know, not only those that seem to fit. Enter linked events, such as a wedding and moving in together, once.</p>
    {error && <p className="err" role="alert">{error}</p>}
    {list?.length === 0 && <p className="empty">No life events yet.</p>}
    {!!list?.length && <><Table head={['Date', 'Event', 'Note', ...(c ? ['Western', 'Better than', 'Vedic', 'Better than'] : []), '']} rows={list.map((e) => {
      const { y, m, x } = iso(e.date), cell = (z: CheckSide) => { const k = z.events.find((v) => v.id === e.id)!; return [<span title={k.reasons.map((v) => v.text).join('\n') || 'No method applies'}>{k.count} of {z.names.length}</span>, <N>{pct(k.rank)}</N>]; };
      return [<button className="link" onClick={() => onGo(noon(e.date))}><N>{fmtDate(y, m, x)}</N></button>, QUESTIONS[e.question].label, <span data-raw>{e.note}</span>, ...(c ? [...cell(c.western), ...cell(c.vedic)] : []), <button className="btn small danger" disabled={busy} onClick={() => { if (confirm(`Delete the event of ${fmtDate(y, m, x)}?`)) void act(async () => { await api(`/api/life/${e.id}`, 'DELETE'); setList(list.filter((v) => v.id !== e.id)); }); }}>Delete</button>];
    })} />
      <div className="bar"><button className="btn primary" disabled={busy} onClick={() => void act(async () => setRes({ key, c: await api<Check>('/api/question', 'POST', { kind: 'check', birth, relocate, settings: s, events: list.map((e) => ({ id: e.id, question: e.question, jd: noon(e.date) })) }) }))}>{busy ? 'Working…' : 'Compare with chance'}</button></div></>}
    {c && <><div className="two">{([['Western', c.western], ['Vedic', c.vedic]] as const).map(([t, z]) => <Verdict key={t} title={t} z={z} />)}</div>
      <p className="hint">Each event is compared with every sixth day of the 5 years before and after it, for the same person and question. "Better than" is the share of those days on which fewer methods agree, with ties counted as half; chance gives 50% on average. Two results are shown, so one of them can look good by luck more easily than a single one. If you change orbs or rules to improve the result, it no longer tests anything.</p></>}
  </>;
}
function Verdict({ title, z }: { title: string; z: CheckSide }) {
  const n = z.events.length, text = n < 10 ? `Too few events to judge. ${n} of at least 10 entered.` : z.luck < 0.05 ? 'Better than chance for these events. Check it on events you have not entered yet.' : 'No better than chance for these events.';
  return <section className="card sub"><h3>{title}</h3><p><b>{text}</b></p><Table narrow head={['Result', '']} rows={[['Average "better than"', <N>{pct(z.mean)}</N>], ['By chance', <N>50%</N>], ['Luck alone does this well', <N>{pct(z.luck)} of the time</N>]]} /></section>;
}
