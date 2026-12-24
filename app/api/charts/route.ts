import { body, route, uuid } from '@/lib/server/http';
import { chartInput, insertChart, listCharts } from '@/lib/server/store';

export const GET = route((req) => listCharts(uuid(new URL(req.url).searchParams.get('database') ?? '')));
export const POST = route(async (req) => insertChart(await body(req, chartInput)));
