import type { Birth } from '@/lib/astro/types';
export const birth = (o: Partial<Birth>): Birth => ({
  year: 2000, month: 1, day: 1, hour: 12, minute: 0, second: 0, timeKnown: true, calendar: 'auto', timeMode: 'zone',
  offsetMinutes: 0, secondOccurrence: false, place: '', tz: 'UTC', lat: 0, lon: 0, ...o,
});
