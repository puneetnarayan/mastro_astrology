import { computeChart } from '@/lib/astro/engine';
import { DEFAULT_SETTINGS } from '@/lib/astro/types';
import { searchCities } from '@/lib/server/cities';
import { query } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

/** Public check that the ephemeris, city list and database all work. Returns no user data. */
export async function GET() {
  const check = async (fn: () => unknown) => { try { return Boolean(await fn()); } catch (e) { console.error('health', e); return false; } };
  const checks = {
    // Sun at J2000 (2000-01-01 12:00 UTC). Data files must load: the fallback ephemeris adds a warning.
    ephemeris: await check(() => {
      const r = computeChart({ year: 2000, month: 1, day: 1, hour: 12, minute: 0, second: 0, timeKnown: true, calendar: 'auto', timeMode: 'zone', offsetMinutes: 0, secondOccurrence: false, place: '', tz: 'UTC', lat: 28, lon: 77 }, DEFAULT_SETTINGS);
      return r.warnings.length === 0 && Math.abs(r.points[0].lon - 280.36892) < 0.001 && r.points.some((p) => p.key === 'chiron');
    }),
    cities: await check(() => searchCities('Mumbai')[0]?.tz === 'Asia/Kolkata'),
    database: await check(async () => (await query('SELECT 1 FROM chart_database LIMIT 1')).length === 1),
  };
  const ok = Object.values(checks).every(Boolean);
  return Response.json({ ok, checks }, { status: ok ? 200 : 503, headers: { 'Cache-Control': 'no-store' } });
}
