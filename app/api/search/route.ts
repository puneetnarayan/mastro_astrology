import { z } from 'zod';
import { searchMany } from '@/lib/astro/search';
import { ANGLES, ASPECT_KEYS, BODY_KEYS, METHOD_KEYS, birthSchema, momentSchema, placeSchema, settingsSchema, type PointKey } from '@/lib/astro/types';
import { body, route } from '@/lib/server/http';

const point = z.enum([...BODY_KEYS, ...Object.keys(ANGLES)] as [PointKey, ...PointKey[]]), method = z.enum(METHOD_KEYS);
const query = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('aspect'), method, key: point, aspect: z.enum(ASPECT_KEYS), natal: point }),
  z.object({ kind: z.literal('degree'), method, key: point, lon: z.number() }),
  z.object({ kind: z.enum(['sign', 'house']), method, key: point }),
  z.object({ kind: z.literal('phase'), phases: z.array(z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)])).min(1) }),
  z.object({ kind: z.literal('station'), key: z.enum(['any', ...BODY_KEYS]) }),
  z.object({ kind: z.literal('angle'), key: z.enum(BODY_KEYS), angle: z.enum(['asc', 'dsc', 'mc', 'ic']) }),
]);
const input = z.object({ query, dir: z.union([z.literal(1), z.literal(-1)]), birth: birthSchema, relocate: placeSchema.nullable(), when: momentSchema, settings: settingsSchema, count: z.number().int().min(1).max(12) });
export const POST = route(async (req) => { const b = await body(req, input); return searchMany(b.query, b.dir, b.birth, b.relocate, b.when, b.settings, b.count); });
