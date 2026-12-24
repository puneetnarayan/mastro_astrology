import { z } from 'zod';
import { forecast } from '@/lib/astro/forecast';
import { birthSchema, momentSchema, placeSchema, ringsSchema, settingsSchema } from '@/lib/astro/types';
import { body, route } from '@/lib/server/http';

const input = z.object({ birth: birthSchema, relocate: placeSchema.nullable(), rings: ringsSchema, when: momentSchema, settings: settingsSchema });
export const POST = route(async (req) => { const b = await body(req, input); return forecast(b.birth, b.relocate, b.rings, b.when, b.settings); });
