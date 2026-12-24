import { HttpError, route, uuid } from '@/lib/server/http';
import { deleteCurve } from '@/lib/server/store';

export const DELETE = route(async (_req, { id }) => { if (!(await deleteCurve(uuid(id)))) throw new HttpError(404, 'Curves not found'); });
