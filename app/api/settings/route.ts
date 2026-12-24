import { z } from 'zod';
import { settingsSchema } from '@/lib/astro/types';
import { query } from '@/lib/server/db';
import { body, route } from '@/lib/server/http';

const input = z.object({ settings: settingsSchema, lastChartId: z.uuid().nullable() });
export const PUT = route(async (req) => { await query('UPDATE account SET preferences = $1', [await body(req, input)]); });
