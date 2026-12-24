import { z } from 'zod';
import { query } from '@/lib/server/db';
import { HttpError, body, isUnique, route } from '@/lib/server/http';
import { listDatabases } from '@/lib/server/store';

export const GET = route(() => listDatabases());
export const POST = route(async (req) => {
  const { name } = await body(req, z.object({ name: z.string().trim().min(1, 'Enter a name').max(60) }));
  try { return (await query('INSERT INTO chart_database (name) VALUES ($1) RETURNING id, name, builtin, hidden, 0 AS count', [name]))[0]; }
  catch (e) { throw isUnique(e) ? new HttpError(409, 'A database with that name already exists') : e; }
});
