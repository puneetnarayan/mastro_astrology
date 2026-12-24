import { HttpError, route, uuid } from '@/lib/server/http';
import { deleteLife } from '@/lib/server/store';

export const DELETE = route(async (_req, { id }) => { if (!(await deleteLife(uuid(id)))) throw new HttpError(404, 'Event not found'); });
