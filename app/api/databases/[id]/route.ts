import { z } from 'zod';
import { query } from '@/lib/server/db';
import { HttpError, body, isUnique, route, uuid } from '@/lib/server/http';

const input = z.object({ name: z.string().trim().min(1, 'Enter a name').max(60).optional(), hidden: z.boolean().optional() });

export const PATCH = route(async (req, { id }) => {
  const b = await body(req, input);
  try {
    // Supplied databases can be hidden but not renamed.
    const r = await query('UPDATE chart_database SET name = COALESCE($2, name), hidden = COALESCE($3, hidden) WHERE id = $1 AND ($2::text IS NULL OR NOT builtin) RETURNING id',
      [uuid(id), b.name ?? null, b.hidden ?? null]);
    if (!r.length) throw new HttpError(404, 'This database cannot be changed');
  } catch (e) { throw isUnique(e) ? new HttpError(409, 'A database with that name already exists') : e; }
});
export const DELETE = route(async (_req, { id }) => {
  const r = await query('DELETE FROM chart_database WHERE id = $1 AND NOT builtin RETURNING id', [uuid(id)]);
  if (!r.length) throw new HttpError(404, 'This database cannot be deleted');
});
