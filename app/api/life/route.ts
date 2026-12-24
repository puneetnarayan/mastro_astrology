import { body, route, uuid } from '@/lib/server/http';
import { insertLife, lifeInput, listLife } from '@/lib/server/store';

export const GET = route((req) => listLife(uuid(new URL(req.url).searchParams.get('chart') ?? '')));
export const POST = route(async (req) => insertLife(await body(req, lifeInput)));
