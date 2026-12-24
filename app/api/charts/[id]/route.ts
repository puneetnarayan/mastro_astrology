import { query } from '@/lib/server/db';
import { HttpError, body, route, uuid } from '@/lib/server/http';
import { chartInput, updateChart } from '@/lib/server/store';

export const PUT = route(async (req, { id }) => {
  const c = await updateChart(uuid(id), await body(req, chartInput));
  if (!c) throw new HttpError(404, 'This chart no longer exists');
  return c;
});
export const DELETE = route(async (_req, { id }) => { await query('DELETE FROM chart WHERE id = $1', [uuid(id)]); });
