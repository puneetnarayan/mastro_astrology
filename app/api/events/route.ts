import { body, route, uuid } from '@/lib/server/http';
import { eventInput, insertEvent, listEvents } from '@/lib/server/store';

export const GET = route((req) => listEvents(uuid(new URL(req.url).searchParams.get('chart') ?? '')));
export const POST = route(async (req) => insertEvent(await body(req, eventInput)));
