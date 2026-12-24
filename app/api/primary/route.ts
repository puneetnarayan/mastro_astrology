import { z } from 'zod';
import { primaryDirections } from '@/lib/astro/primary';
import { ASPECT_KEYS, PD_KEYS, PD_METHODS, birthSchema, placeSchema, settingsSchema, type PdKey, type PdMethod } from '@/lib/astro/types';
import { body, route } from '@/lib/server/http';

const options = z.object({
  method: z.enum(Object.keys(PD_METHODS) as [PdMethod, ...PdMethod[]]), plane: z.enum(['zodiaco', 'mundo']), key: z.enum(Object.keys(PD_KEYS) as [PdKey, ...PdKey[]]),
  converse: z.boolean(), significators: z.enum(['angles', 'all']), aspects: z.array(z.enum(ASPECT_KEYS)).min(1), maxAge: z.number().min(1).max(130),
});
const input = z.object({ birth: birthSchema, relocate: placeSchema.nullable(), options, settings: settingsSchema });
export const POST = route(async (req) => { const b = await body(req, input); return primaryDirections(b.birth, b.relocate, b.options, b.settings); });
