import { route } from '@/lib/server/http';
import { searchCities } from '@/lib/server/cities';
export const GET = route(async (req) => searchCities((new URL(req.url).searchParams.get('q') ?? '').slice(0, 100)));
