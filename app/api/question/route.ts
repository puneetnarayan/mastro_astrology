import { z } from 'zod';
import { ask, check } from '@/lib/astro/question';
import { QUESTION_KEYS } from '@/lib/astro/questions';
import { birthSchema, placeSchema, settingsSchema } from '@/lib/astro/types';
import { body, route } from '@/lib/server/http';

const jd = z.number().min(990000).max(2700000), base = { birth: birthSchema, relocate: placeSchema.nullable(), settings: settingsSchema };
const input = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('ask'), ...base, question: z.enum(QUESTION_KEYS), from: jd, years: z.number().int().min(1).max(20), margin: z.number().int().min(0).max(60) }),
  z.object({ kind: z.literal('check'), ...base, events: z.array(z.object({ id: z.string().max(40), question: z.enum(QUESTION_KEYS), jd })).min(1, 'Add an event first').max(60) }),
]);
export const POST = route(async (req) => {
  const b = await body(req, input);
  return b.kind === 'ask' ? ask(b) : check(b.birth, b.relocate, b.settings, b.events);
});
