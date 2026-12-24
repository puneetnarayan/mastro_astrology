import { HttpError, route, uuid } from '@/lib/server/http';
import { deleteEvent } from '@/lib/server/store';

export const DELETE = route(async (_req, { id }) => { if (!(await deleteEvent(uuid(id)))) throw new HttpError(404, 'Event not found'); });
