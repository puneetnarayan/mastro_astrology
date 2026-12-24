import { z } from 'zod';
import { computeChart } from '@/lib/astro/engine';
import { birthSchema, settingsSchema } from '@/lib/astro/types';
import { body, route } from '@/lib/server/http';

const input = z.object({ birth: birthSchema, settings: settingsSchema });
export const POST = route(async (req) => { const b = await body(req, input); return computeChart(b.birth, b.settings); });
