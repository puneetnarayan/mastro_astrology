/** Interpretation of a chart: factors, their texts and keywords, and the synthesis of keywords. Client safe. */
import { houseIn, midpoints, offMod, signOf } from '../astro/analysis';
import { ASPECTS, type Aspect, type AspectKey, type Point, type PointKey } from '../astro/types';
import { DOMAIN, HOUSE_TEXT, MOVER, POINTS, POINT_NAMES, SIGN_NAMES, SIGN_TEXT, TEN, WORDS, pairWords, type Lang, type Tone } from './corpus';

/** Key of a text: sign:sun:0, house:sun:1, aspect:sun:moon:H, transit:saturn:sun:D or mid:sun:moon:mars. */
export type Phrase = { key: string; lang: Lang; body: string; words: string[] };
export type Factor = { key: string; kind: 'sign' | 'house' | 'aspect' | 'transit' | 'mid'; a: PointKey; b?: PointKey; c?: PointKey; sign?: number; house?: number; aspect?: AspectKey; orb?: number };
export type Entry = { title: string; body: string; words: string[]; own: boolean };
const I = (l: Lang) => (l === 'fr' ? 1 : 0), cap = (t: string) => t[0].toUpperCase() + t.slice(1), ORD = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;
const name = (k: PointKey, l: Lang) => POINT_NAMES[k]![I(l)], dom = (k: PointKey, l: Lang) => DOMAIN[k]![I(l)];
/** Slow planets stay in a sign for years, so their sign says nothing about one person: they get a text but no keywords. */
const PERSONAL: readonly string[] = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'asc', 'mc'];
const TONE = { en: { N: 'conjunct', H: 'in harmony with', D: 'in tension with' }, fr: { N: 'en conjonction', H: 'en harmonie', D: 'en tension' } } as const;
/** French contraction of "de" before an article. */
const de = (t: string) => t.split(' et ').map((x) => (x.startsWith('le ') ? `du ${x.slice(3)}` : x.startsWith('les ') ? `des ${x.slice(4)}` : `de ${x}`)).join(' et ');

export function standard(key: string, l: Lang): Omit<Entry, 'own'> {
  const [kind, x, y, z] = key.split(':'), a = x as PointKey, i = I(l), say = (w: string[]) => w.map((k) => WORDS[k][l]);
  if (kind === 'sign') { const t = SIGN_TEXT[+y]; return { title: `${name(a, l)} ${l === 'fr' ? 'en' : 'in'} ${SIGN_NAMES[+y][i]}`, body: `${cap(dom(a, l))}${l === 'fr' ? ' : ' : ': '}${t[i]}.`, words: PERSONAL.includes(a) ? say(t[2].split(' ')) : [] }; }
  if (kind === 'house') { const t = HOUSE_TEXT[+y - 1]; return { title: l === 'fr' ? `${name(a, l)} en maison ${y}` : `${name(a, l)} in the ${ORD(+y)} house`, body: l === 'fr' ? `${cap(dom(a, l))} : domaines concernés, ${t[1]}.` : `${cap(dom(a, l))}: found above all in ${t[0]}.`, words: say(t[2].split(' ')) }; }
  const b = y as PointKey;
  if (kind === 'mid') { const c = z as PointKey; return { title: `${name(c, l)} = ${name(a, l)}/${name(b, l)}`, body: l === 'fr' ? `${cap(dom(c, l))} : point de rencontre entre ${dom(a, l)} et ${dom(b, l)}.` : `${cap(dom(c, l))}: where ${dom(a, l)} and ${dom(b, l)} meet.`, words: say(pairWords(a, b, 'N')) }; }
  const t = z as Tone, title = `${kind === 'transit' ? (l === 'fr' ? 'Transit : ' : 'Moving ') : ''}${l === 'fr' ? `${name(a, l)} et ${name(b, l)}, ${TONE.fr[t]}` : `${name(a, l)} ${TONE.en[t]} ${name(b, l)}`}`, words = say(pairWords(a, b, t));
  if (kind === 'transit') {
    const m = MOVER[a]?.[i] ?? (l === 'fr' ? 'Une phase nouvelle' : 'A new phase'), d = dom(b, l);
    return { title, words, body: l === 'fr' ? `${m} : ${t === 'H' ? `soutien pour ${d}` : t === 'D' ? `tension sur ${d}, un ajustement est nécessaire` : `accent mis sur ${d}`}.` : `${m}: ${t === 'H' ? `support for ${d}` : t === 'D' ? `strain on ${d}, some adjustment is needed` : `the focus is on ${d}`}.` };
  }
  return { title, words, body: l === 'fr' ? (t === 'H' ? `Soutien mutuel ${de(dom(a, l))} et ${de(dom(b, l))} : l’entente vient sans effort.` : t === 'D' ? `Tiraillement entre ${dom(a, l)} et ${dom(b, l)} : un effort est nécessaire, et il porte ses fruits.` : `Fusion ${de(dom(a, l))} et ${de(dom(b, l))} : l’un ne va pas sans l’autre.`)
    : t === 'H' ? `${cap(dom(a, l))} and ${dom(b, l)} help each other without effort.` : t === 'D' ? `${cap(dom(a, l))} and ${dom(b, l)} pull in different directions. It takes work, and the work pays.` : `${cap(dom(a, l))} and ${dom(b, l)} act as one, for better or worse.` };
}
export function entry(key: string, l: Lang, own: Phrase[]): Entry {
  const s = standard(key, l), p = own.find((x) => x.key === key && x.lang === l);
  return p ? { title: s.title, body: p.body, words: p.words, own: true } : { ...s, own: false };
}

const known = (k: PointKey) => POINTS.includes(k), order = (a: PointKey, b: PointKey) => (POINTS.indexOf(a) <= POINTS.indexOf(b) ? [a, b] : [b, a]);
const toneOf = (t: AspectKey): Tone => ASPECTS[t].nature as Tone;
export type Include = { signs: boolean; houses: boolean; aspects: boolean; mids: boolean };
export function natalFactors(pts: Point[], cusps: number[] | null, aspects: Aspect[], o: Include): Factor[] {
  const p = pts.filter((x) => known(x.key)), out: Factor[] = [];
  if (o.signs) for (const x of p) out.push({ key: `sign:${x.key}:${signOf(x.lon)}`, kind: 'sign', a: x.key, sign: signOf(x.lon) });
  if (o.houses && cusps) for (const x of p) if (x.key !== 'asc' && x.key !== 'mc') { const h = houseIn(x.lon, cusps); out.push({ key: `house:${x.key}:${h}`, kind: 'house', a: x.key, house: h }); }
  if (o.aspects) for (const x of aspects) if (known(x.a) && known(x.b)) { const [a, b] = order(x.a, x.b); out.push({ key: `aspect:${a}:${b}:${toneOf(x.type)}`, kind: 'aspect', a, b, aspect: x.type, orb: x.orb }); }
  if (o.mids) { const m = midpoints(p.filter((x) => (TEN as readonly string[]).includes(x.key))); for (const c of p) for (const q of m) { const orb = Math.abs(offMod(c.lon - q.lon, 90)); if (c.key !== q.a && c.key !== q.b && orb <= 1) { const [a, b] = order(q.a, q.b); out.push({ key: `mid:${a}:${b}:${c.key}`, kind: 'mid', a, b, c: c.key, orb }); } } }
  return out;
}
/** Aspects of a moving wheel to the natal chart: `a` moves. */
export const transitFactors = (l: Aspect[]): Factor[] => l.filter((x) => known(x.a) && known(x.b)).map((x) => ({ key: `transit:${x.a}:${x.b}:${toneOf(x.type)}`, kind: 'transit', a: x.a, b: x.b, aspect: x.type, orb: x.orb }));

/** The factors that could have stood in the place of this one. */
function rivals(f: Factor): string[] {
  if (f.kind === 'sign') return SIGN_TEXT.map((_, i) => `sign:${f.a}:${i}`);
  if (f.kind === 'house') return HOUSE_TEXT.map((_, i) => `house:${f.a}:${i + 1}`);
  if (f.kind === 'mid') return TEN.flatMap((a, i) => TEN.slice(i + 1).map((b) => `mid:${a}:${b}:${f.c}`));
  // A moving point can meet any natal point, its own included. A natal pair is written once.
  const pairs = POINTS.flatMap((a, i) => (f.kind === 'transit' ? POINTS : POINTS.slice(i + 1)).map((b) => [a, b] as const));
  return pairs.flatMap(([a, b]) => (['H', 'D', 'N'] as const).map((t) => `${f.kind}:${a}:${b}:${t}`));
}
export type Rated = { word: string; score: number; family: string; expected: number; factors: Factor[] };
export type Branch = Rated & { near: Rated[] };
/** Keywords rated by how unlikely it is to meet them this often: 10 for one chance in ten, 20 for one in a hundred. */
export function rate(fs: Factor[], l: Lang, own: Phrase[]): Rated[] {
  const uses = new Map<string, Factor[]>(), cache = new Map<string, Map<string, number>>(), slots: Map<string, number>[] = [];
  const family = new Map(Object.values(WORDS).map((w) => [w[l], w.family]));
  for (const f of fs) {
    for (const w of new Set(entry(f.key, l, own).words)) uses.set(w, [...(uses.get(w) ?? []), f]);
    const id = f.kind === 'aspect' || f.kind === 'transit' ? f.kind : `${f.kind}:${f.kind === 'mid' ? f.c : f.a}`; let p = cache.get(id);
    if (!p) { p = new Map(); const r = rivals(f); for (const k of r) for (const w of new Set(entry(k, l, own).words)) p.set(w, (p.get(w) ?? 0) + 1 / r.length); cache.set(id, p); }
    slots.push(p);
  }
  return [...uses].map(([word, factors]) => {
    // Chance of meeting the word at least this often if each factor were drawn at random from its rivals.
    let d = [1], expected = 0; const n = factors.length;
    for (const s of slots) { const p = Math.min(1, s.get(word) ?? 0); expected += p; if (p) { const e = Array(d.length + 1).fill(0); d.forEach((x, i) => { e[i] += x * (1 - p); e[i + 1] += x * p; }); d = e; } }
    const tail = d.slice(n).reduce((a, b) => a + b, 0);
    return { word, factors, expected, family: family.get(word) ?? word, score: Math.max(0, -10 * Math.log10(Math.max(tail, 1e-12))) };
  }).sort((a, b) => b.score - a.score || b.factors.length - a.factors.length || a.word.localeCompare(b.word));
}
/** Main keywords, strongest first, with the words of the same family beneath them. */
export function tree(r: Rated[], most: number, group: boolean): Branch[] {
  const left = r.filter((x) => x.factors.length > 1 || x.score >= 10), out: Branch[] = [];
  while (left.length && out.length < most) { const top = left.shift()!, near = group ? left.filter((x) => x.family === top.family) : []; near.forEach((x) => left.splice(left.indexOf(x), 1)); out.push({ ...top, near }); }
  return out;
}
/** Every text that can be edited, for the phrase editor. */
export const validKey = (k: string) => {
  const [kind, a, b, c, ...rest] = k.split(':'), P = POINTS as readonly string[], n = Number(b);
  return !rest.length && P.includes(a) && (kind === 'sign' ? /^\d+$/.test(b) && n < 12 && c === undefined : kind === 'house' ? /^\d+$/.test(b) && n >= 1 && n <= 12 && c === undefined : kind === 'aspect' || kind === 'transit' ? P.includes(b) && ['N', 'H', 'D'].includes(c) : kind === 'mid' ? P.includes(b) && P.includes(c) : false);
};
