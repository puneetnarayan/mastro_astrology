import { body, route, uuid } from '@/lib/server/http';
import { curveInput, insertCurve, listCurves } from '@/lib/server/store';

export const GET = route((req) => listCurves(uuid(new URL(req.url).searchParams.get('chart') ?? '')));
export const POST = route(async (req) => insertCurve(await body(req, curveInput)));
