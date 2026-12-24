import { z } from 'zod';
import { curveRunSchema, type CurveRun } from '../astro/curves';
import { QUESTION_KEYS, type QuestionKey } from '../astro/questions';
import { DEFAULT_SETTINGS, birthSchema, momentSchema, placeSchema, ringsSchema, settingsSchema, type Birth, type Settings } from '../astro/types';
import { LANGS, type Lang } from '../interpret/corpus';
import { validKey, type Phrase } from '../interpret/engine';
import { pool, query } from './db';
import { HttpError } from './http';

export type Prefs = { settings: Settings; lastChartId: string | null };
export type ChartDb = { id: string; name: string; builtin: boolean; hidden: boolean; count: number };
export type SavedChart = { id: string; databaseId: string; name: string; birth: Birth; notes: string; source: string };

export const chartInput = z.object({
  databaseId: z.uuid(), name: z.string().trim().min(1, 'Enter a name').max(120), birth: birthSchema,
  notes: z.string().max(10_000), source: z.string().trim().max(500),
});

/** Merges stored settings over the defaults so settings added later get a value. */
export function readPrefs(raw: { settings?: unknown; lastChartId?: unknown }): Prefs {
  const s = (raw.settings ?? {}) as Partial<Settings>;
  const merged = settingsSchema.safeParse({
    ...DEFAULT_SETTINGS, ...s, factors: { ...DEFAULT_SETTINGS.factors, ...s.factors }, orbs: { ...DEFAULT_SETTINGS.orbs, ...s.orbs },
    orbSets: { ...DEFAULT_SETTINGS.orbSets, ...s.orbSets }, forecast: { ...DEFAULT_SETTINGS.forecast, ...s.forecast },
  });
  return { settings: merged.success ? merged.data : DEFAULT_SETTINGS, lastChartId: typeof raw.lastChartId === 'string' ? raw.lastChartId : null };
}
export async function getPrefs() {
  const [r] = await query<{ preferences: object }>('SELECT preferences FROM account');
  return readPrefs(r?.preferences ?? {});
}
export const listDatabases = () => query<ChartDb>(
  `SELECT d.id, d.name, d.builtin, d.hidden, count(c.id)::int AS count FROM chart_database d LEFT JOIN chart c ON c.database_id = d.id
   GROUP BY d.id ORDER BY d.builtin DESC, d.created_at, CASE d.name WHEN 'User' THEN 0 WHEN 'Clients' THEN 1 WHEN 'Public' THEN 2 ELSE 3 END, lower(d.name)`);
const COLS = 'id, database_id AS "databaseId", name, birth, notes, source';
export const listCharts = (db: string) => query<SavedChart>(`SELECT ${COLS} FROM chart WHERE database_id = $1 ORDER BY lower(name), created_at`, [db]);
export const getChart = async (id: string) => (await query<SavedChart>(`SELECT ${COLS} FROM chart WHERE id = $1`, [id]))[0] ?? null;
export const insertChart = async (c: z.infer<typeof chartInput>) => (await query<SavedChart>(
  `INSERT INTO chart (database_id, name, birth, notes, source) VALUES ($1,$2,$3,$4,$5) RETURNING ${COLS}`, [c.databaseId, c.name, c.birth, c.notes, c.source]))[0];
export const updateChart = async (id: string, c: z.infer<typeof chartInput>) => (await query<SavedChart>(
  `UPDATE chart SET database_id=$2, name=$3, birth=$4, notes=$5, source=$6, updated_at=now() WHERE id=$1 RETURNING ${COLS}`,
  [id, c.databaseId, c.name, c.birth, c.notes, c.source]))[0] ?? null;

export const setupSchema = z.object({ rings: ringsSchema.min(1), when: momentSchema, relocate: placeSchema.nullable() });
export type Setup = z.infer<typeof setupSchema>;
export type SavedEvent = { id: string; name: string; setup: Setup };
export const eventInput = z.object({ chartId: z.uuid(), name: z.string().trim().min(1, 'Enter a name').max(120), setup: setupSchema });
export const listEvents = (chart: string) => query<SavedEvent>('SELECT id, name, setup FROM event WHERE chart_id = $1 ORDER BY created_at', [chart]);
export async function insertEvent(e: z.infer<typeof eventInput>) {
  const [r] = await query<SavedEvent>('INSERT INTO event (chart_id, name, setup) SELECT id, $2, $3 FROM chart WHERE id = $1 RETURNING id, name, setup', [e.chartId, e.name, e.setup]);
  if (!r) throw new HttpError(404, 'Save the chart first');
  return r;
}
export const deleteEvent = async (id: string) => (await query('DELETE FROM event WHERE id = $1 RETURNING id', [id])).length > 0;

export type CurveSet = { id: string; name: string; run: CurveRun; createdAt: string };
export const curveInput = z.object({ chartId: z.uuid(), name: z.string().trim().min(1, 'Enter a description').max(120), run: curveRunSchema });
const CURVE = 'id, name, run, created_at AS "createdAt"';
export const listCurves = (chart: string) => query<CurveSet>(`SELECT ${CURVE} FROM curve_set WHERE chart_id = $1 ORDER BY created_at DESC`, [chart]);
export async function insertCurve(c: z.infer<typeof curveInput>) {
  const [r] = await query<CurveSet>(`INSERT INTO curve_set (chart_id, name, run) SELECT id, $2, $3 FROM chart WHERE id = $1 RETURNING ${CURVE}`, [c.chartId, c.name, c.run]);
  if (!r) throw new HttpError(404, 'Save the chart first');
  return r;
}
export const deleteCurve = async (id: string) => (await query('DELETE FROM curve_set WHERE id = $1 RETURNING id', [id])).length > 0;

export type LifeEvent = { id: string; question: QuestionKey; date: string; note: string };
export const lifeInput = z.object({ chartId: z.uuid(), question: z.enum(QUESTION_KEYS), date: z.iso.date('Enter the date of the event'), note: z.string().trim().max(200) });
const LIFE = `id, question, to_char(on_date, 'YYYY-MM-DD') AS date, note`;
export const listLife = (chart: string) => query<LifeEvent>(`SELECT ${LIFE} FROM life_event WHERE chart_id = $1 ORDER BY on_date, created_at`, [chart]);
export async function insertLife(e: z.infer<typeof lifeInput>) {
  const [r] = await query<LifeEvent>(`INSERT INTO life_event (chart_id, question, on_date, note) SELECT id, $2, $3, $4 FROM chart WHERE id = $1 RETURNING ${LIFE}`, [e.chartId, e.question, e.date, e.note]);
  if (!r) throw new HttpError(404, 'Save the chart first');
  return r;
}
export const deleteLife = async (id: string) => (await query('DELETE FROM life_event WHERE id = $1 RETURNING id', [id])).length > 0;

const word = z.string().trim().min(1).max(40), phraseId = { key: z.string().max(60).refine(validKey, 'Unknown text'), lang: z.enum(Object.keys(LANGS) as [Lang, ...Lang[]]) };
export const phraseKey = z.object(phraseId);
export const phraseInput = z.object({ ...phraseId, body: z.string().trim().min(1, 'Enter a text').max(4000), words: z.array(word).max(20) });
export const listPhrases = () => query<Phrase>('SELECT key, lang, body, words FROM phrase ORDER BY key, lang');
export const savePhrase = (p: Phrase) => query('INSERT INTO phrase (key, lang, body, words) VALUES ($1, $2, $3, $4) ON CONFLICT (key, lang) DO UPDATE SET body = $3, words = $4', [p.key, p.lang, p.body, JSON.stringify(p.words)]);
export const deletePhrase = (p: z.infer<typeof phraseKey>) => query('DELETE FROM phrase WHERE key = $1 AND lang = $2', [p.key, p.lang]);

/** Preferences and own texts. Charts are not part of it. */
export const backupSchema = z.object({ kind: z.literal('astrology-preferences', 'This is not a preferences backup'), version: z.literal(1), settings: settingsSchema, phrases: z.array(phraseInput).max(20000) });
export async function readBackup(): Promise<z.infer<typeof backupSchema>> { return { kind: 'astrology-preferences', version: 1, settings: (await getPrefs()).settings, phrases: await listPhrases() }; }
/** Replaces preferences and own texts together, or changes nothing. */
export async function restoreBackup(b: z.infer<typeof backupSchema>) {
  const c = await pool().connect();
  try {
    await c.query('BEGIN');
    await c.query("UPDATE account SET preferences = jsonb_set(preferences, '{settings}', $1)", [JSON.stringify(b.settings)]);
    await c.query('DELETE FROM phrase');
    await c.query("INSERT INTO phrase (key, lang, body, words) SELECT DISTINCT ON (x->>'key', x->>'lang') x->>'key', x->>'lang', x->>'body', x->'words' FROM jsonb_array_elements($1::jsonb) x", [JSON.stringify(b.phrases)]);
    await c.query('COMMIT');
  } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  return b;
}
