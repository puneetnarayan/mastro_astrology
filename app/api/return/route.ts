import { z } from 'zod';
import { returnReport } from '@/lib/astro/forecast';
import { birthSchema, placeSchema, settingsSchema } from '@/lib/astro/types';
import { body, route } from '@/lib/server/http';

const input = z.object({ birth: birthSchema, relocate: placeSchema.nullable(), year: z.number().int().min(-2999).max(2998), precession: z.boolean(), at: placeSchema, ref: z.enum(['mc', 'asc']), settings: settingsSchema });
export const POST = route(async (req) => { const b = await body(req, input); return returnReport(b.birth, b.relocate, b.year, b.precession, b.at, b.ref, b.settings); });
