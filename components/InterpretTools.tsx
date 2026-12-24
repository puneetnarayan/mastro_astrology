'use client';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { SIGN_NAMES, HOUSE_TEXT, POINTS, POINT_NAMES, WORDS, type Lang } from '@/lib/interpret/corpus';
import { entry, natalFactors, rate, standard, transitFactors, tree, type Factor, type Phrase, type Rated } from '@/lib/interpret/engine';
import { ASPECTS, SIGNS, signName, type PointKey } from '@/lib/astro/types';
import { api } from '@/lib/client';
import { Dialog } from './Dialog';
import { Glyph } from './Glyph';
import { Load, N, Sel, Table, need, useKept } from './ToolParts';
import type { V } from './Tools';

const msg = (e: unknown) => (e as Error).message;
function usePhrases() {
  const [list, setList] = useState<Phrase[] | null>(null), [error, setError] = useState('');
  useEffect(() => { let on = true; api<Phrase[]>('/api/phrases').then((r) => on && setList(r)).catch((e) => on && setError(msg(e))); return () => { on = false; }; }, []);
  const save = async (p: Phrase) => { await api('/api/phrases', 'PUT', p); setList((l) => [...(l ?? []).filter((x) => x.key !== p.key || x.lang !== p.lang), p]); };
  const drop = async (key: string, lang: Lang) => { await api('/api/phrases', 'DELETE', { key, lang }); setList((l) => (l ?? []).filter((x) => x.key !== key || x.lang !== lang)); };
  return { list, error, save, drop };
}
type Store = ReturnType<typeof usePhrases>;

/** A factor written with symbols, as in a signature. */
function Sig({ f }: { f: Factor }) {
  const G = ({ k }: { k: string }) => <Glyph k={k} size={15} />;
  if (f.kind === 'sign') return <span className="sig"><G k={f.a} /><G k={SIGNS[f.sign!]} /></span>;
  if (f.kind === 'house') return <span className="sig"><G k={f.a} />{f.house}</span>;
  if (f.kind === 'mid') return <span className="sig"><G k={f.c!} />=<G k={f.a} />/<G k={f.b!} /></span>;
  return <span className={`sig asp-${ASPECTS[f.aspect!].nature}`}>{f.kind === 'transit' && '→ '}<G k={f.a} /><G k={f.aspect!} /><G k={f.b!} /></span>;
}
function Editor({ k, lang, store, onClose }: { k: string; lang: Lang; store: Store; onClose?: () => void }) {
  const e = entry(k, lang, store.list ?? []), std = standard(k, lang), [body, setBody] = useState(e.body), [words, setWords] = useState(e.words.join(', ')), [busy, setBusy] = useState(false), [note, setNote] = useState(''), id = `words-${lang}`;
  const act = (f: () => Promise<void>, done: string) => async () => { setBusy(true); setNote(''); try { await f(); setNote(done); onClose?.(); } catch (x) { setNote(msg(x)); } finally { setBusy(false); } };
  const list = [...new Set(words.split(',').map((w) => w.trim()).filter(Boolean))];
  return <form className="editor" onSubmit={(x) => { x.preventDefault(); void act(() => store.save({ key: k, lang, body: body.trim(), words: list }), 'Saved')(); }}>
    <h3 data-raw>{std.title}</h3>
    <label>Text<textarea rows={4} maxLength={4000} required value={body} onChange={(x) => setBody(x.target.value)} /></label>
    <label>Keywords, separated by commas<input list={id} value={words} onChange={(x) => setWords(x.target.value)} /></label>
    <details><summary>Keywords in use</summary><p className="hint" data-raw>{Object.values(WORDS).map((w) => w[lang]).sort((a, b) => a.localeCompare(b, lang)).join(', ')}</p></details>
    <div className="bar"><button className="btn primary" disabled={busy}>Save text</button><button type="button" className="btn" disabled={busy || !e.own} onClick={() => void act(async () => { await store.drop(k, lang); setBody(std.body); setWords(std.words.join(', ')); }, 'Standard text restored')()}>Restore the standard text</button><span role="status">{note}</span></div>
  </form>;
}

export function Interpret({ src, first, natal, rings, s }: V) {
  const store = usePhrases(), lang = s.language, ring = rings.find((r) => r.points === src.points), event = src !== first && !!ring && ring.method !== 'SY' && ring.method !== 'SR';
  const [o, setO] = useKept('int.o', () => ({ signs: true, houses: true, aspects: true, mids: false, group: true, scores: true, most: '12', point: 'all' })), [word, setWord] = useState<string | null>(null), [open, setOpen] = useState<Factor | null>(null), [edit, setEdit] = useState<string | null>(null);
  const all = useMemo(() => (event ? transitFactors(ring!.toNatal) : natalFactors(src.points, src.cusps, src === first ? natal.aspects : ring?.own ?? [], o)), [event, ring, src, first, natal, o]);
  const fs = useMemo(() => all.filter((f) => o.point === 'all' || f.a === o.point || f.b === o.point || f.c === o.point), [all, o.point]);
  const own = store.list, rated = useMemo(() => (own ? rate(fs, lang, own) : []), [fs, lang, own]), t = useMemo(() => tree(rated, +o.most, o.group), [rated, o.most, o.group]);
  if (!own) return <Load error={store.error} />;
  const chosen = rated.find((r) => r.word === word) ?? null, shown = chosen ? fs.filter((f) => chosen.factors.includes(f)) : fs;
  const Chk = ({ k, children }: { k: 'signs' | 'houses' | 'aspects' | 'mids' | 'group' | 'scores'; children: ReactNode }) => <label className="chk"><input type="checkbox" checked={o[k]} onChange={(e) => setO({ ...o, [k]: e.target.checked })} />{children}</label>;
  const Word = ({ r, main }: { r: Rated; main?: boolean }) => <button className={`word ${main ? 'main' : ''}`} aria-pressed={word === r.word} onClick={() => setWord(word === r.word ? null : r.word)}><span data-raw>{r.word}</span>{o.scores && <small className="n">{r.score.toFixed(0)}</small>}</button>;
  return <>
    <div className="fields"><Sel label="Point" value={o.point} set={(point) => setO({ ...o, point })} options={[['all', 'All'], ...POINTS.filter((k) => natal.points.some((p) => p.key === k)).map((k) => [k, POINT_NAMES[k]![0]] as const)]} /><Sel label="Main keywords" value={o.most} set={(most) => setO({ ...o, most })} options={[['6', 'Few (6)'], ['12', 'Normal (12)'], ['99', 'All']]} /></div>
    <div className="bar">{!event && <><Chk k="signs">Signs</Chk><Chk k="houses">Houses</Chk><Chk k="aspects">Aspects</Chk><Chk k="mids">Midpoints</Chk></>}<Chk k="group">Group similar words</Chk><Chk k="scores">Show scores</Chk></div>
    {event && <p className="note">Aspects of the moving wheel to the natal chart, with texts for transits.</p>}
    {fs.length === 0 ? need('No factor to interpret with these choices.') : <div className="two">
      <section className="syncol"><h3>Synthesis</h3>
        {chosen && <div className="card sub"><h3 data-raw>{chosen.word}</h3><div className="sigs">{chosen.factors.map((f) => <button key={f.key} className="btn small" title={entry(f.key, lang, own).title} onClick={() => setOpen(f)}><Sig f={f} /></button>)}</div><p className="hint"><span>Times found</span>: {chosen.factors.length}. <span>Expected by chance</span>: {chosen.expected.toFixed(1)}. <button className="link" onClick={() => setWord(null)}>Show all factors</button></p></div>}
        <ol className="syn">{t.map((b) => <li key={b.word}><Word r={b} main />{b.near.length > 0 && <div>{b.near.map((n) => <Word key={n.word} r={n} />)}</div>}</li>)}</ol>
        <p className="hint">A score shows how unusual it is to meet a word this often: 10 is about one chance in ten, 20 one in a hundred. It measures repetition in our texts, not truth. Scores do not match Mastro, whose texts are different.</p></section>
      <section><h3>Interpretations</h3><ul className="texts">{shown.map((f) => { const e = entry(f.key, lang, own); return <li key={f.key}><div className="bar"><button className="link" onClick={() => setOpen(f)}><Sig f={f} /></button><b className="grow" data-raw>{e.title}</b>{e.own && <small>own text</small>}<button className="btn small" onClick={() => setEdit(f.key)}>Edit</button></div><p data-raw>{e.body}</p><p className="hint" data-raw>{e.words.join(' · ')}</p></li>; })}</ul></section></div>}
    <p className="hint">Traditional symbolism in our own words, for reflection. It is not a tested description of a person.</p>
    {open && <Dialog title={entry(open.key, lang, own).title} onClose={() => setOpen(null)}><p data-raw>{entry(open.key, lang, own).body}</p><div className="sigs">{entry(open.key, lang, own).words.map((w) => <button key={w} className="btn small" onClick={() => { setWord(w); setOpen(null); }}><span data-raw>{w}</span></button>)}</div></Dialog>}
    {edit && <Dialog title="Edit text" onClose={() => setEdit(null)}><Editor k={edit} lang={lang} store={store} onClose={() => setEdit(null)} /></Dialog>}
  </>;
}

const KINDS = [['sign', 'Point in a sign'], ['house', 'Point in a house'], ['aspect', 'Natal aspect'], ['transit', 'Transit to natal'], ['mid', 'Midpoint']] as const;
export function PhraseEditor({ s }: V) {
  const store = usePhrases(), [kind, setKind] = useState<string>('sign'), [a, setA] = useState<string>('sun'), [b, setB] = useState<string>('moon'), [c, setC] = useState<string>('mars'), [n, setN] = useState('0'), [tone, setTone] = useState('H');
  if (!store.list) return <Load error={store.error} />;
  const pts = POINTS.map((k) => [k, POINT_NAMES[k]![0]] as const), [x, y] = POINTS.indexOf(a as PointKey) <= POINTS.indexOf(b as PointKey) || kind === 'transit' ? [a, b] : [b, a];
  const key = kind === 'sign' ? `sign:${a}:${n}` : kind === 'house' ? `house:${a}:${Number(n) + 1}` : kind === 'mid' ? `mid:${x}:${y}:${c}` : `${kind}:${x}:${y}:${tone}`, bad = (kind === 'aspect' || kind === 'mid') && a === b;
  const pick = (k: string) => { const [t, p, q, r] = k.split(':'); setKind(t); setA(p); if (t === 'sign') setN(q); else if (t === 'house') setN(String(+q - 1)); else { setB(q); if (t === 'mid') setC(r); else setTone(r); } };
  return <>
    <div className="fields"><Sel label="Kind" value={kind} set={setKind} options={[...KINDS]} /><Sel label={kind === 'transit' ? 'Moving point' : 'Point'} value={a} set={setA} options={pts} />
      {kind === 'sign' && <Sel label="Sign" value={n} set={setN} options={SIGN_NAMES.map((_, i) => [String(i), signName(i)] as const)} />}{kind === 'house' && <Sel label="House" value={n} set={setN} options={HOUSE_TEXT.map((_, i) => [String(i), String(i + 1)] as const)} />}
      {kind !== 'sign' && kind !== 'house' && <Sel label={kind === 'transit' ? 'Natal point' : 'Second point'} value={b} set={setB} options={pts} />}
      {kind === 'mid' && <Sel label="Point at the midpoint" value={c} set={setC} options={pts} />}{(kind === 'aspect' || kind === 'transit') && <Sel label="Aspect" value={tone} set={setTone} options={[['N', 'Conjunction'], ['H', 'Harmonious'], ['D', 'Tense']]} />}</div>
    {bad ? <p className="err">Choose two different points.</p> : <Editor key={key + s.language} k={key} lang={s.language} store={store} />}
    <p className="hint">Your texts replace the standard ones in the language chosen in Preferences, and their keywords count in the synthesis.</p>
    <h3>Your own texts</h3>
    {store.list.length ? <Table head={['Factor', 'Language', 'Text']} rows={[...store.list].sort((u, v) => u.key.localeCompare(v.key)).map((p) => [p.lang === s.language ? <button className="link" onClick={() => pick(p.key)}><span data-raw>{standard(p.key, p.lang).title}</span></button> : <span data-raw>{standard(p.key, p.lang).title}</span>, <N>{p.lang.toUpperCase()}</N>, <span className="wrap" data-raw>{p.body}</span>])} /> : <p className="empty">None yet. All texts are the standard ones.</p>}
  </>;
}
