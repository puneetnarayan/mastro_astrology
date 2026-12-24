import { civilDate, julianDay, offsetAt, resolveTime } from './time';
import type { Birth, Moment, Place } from './types';

const JD_UNIX = 2440587.5;
export const UNITS = { minute: 'Minute', hour: 'Hour', day: 'Day', week: 'Week', month: 'Month', year: 'Year' } as const;
export type Unit = keyof typeof UNITS;

export const jdNow = () => Date.now() / 86400000 + JD_UNIX;
const cal = (jd: number) => (jd < 2299160.5 ? 'julian' : 'gregorian') as 'julian' | 'gregorian';
export const offsetOf = (m: Moment) => offsetAt(m.tz, (m.jd - JD_UNIX) * 86400000, m.lon);
/** Local clock reading at the place. */
export const localOf = (m: Moment) => { const jd = m.jd + offsetOf(m) / 86400; return civilDate(jd, cal(jd)); };

const birthAt = (p: Place, c: ReturnType<typeof civilDate>): Birth => ({
  ...c, timeKnown: true, calendar: 'auto', timeMode: 'zone', offsetMinutes: 0, secondOccurrence: false, place: p.place, tz: p.tz || 'UTC', lat: p.lat, lon: p.lon,
});
/** Instant of a local clock reading. Throws BirthDataError for a date that does not exist. */
export const jdFromLocal = (p: Place, c: ReturnType<typeof civilDate>) => resolveTime(birthAt(p, c), (x) => x).jdUt;

/** Chart data for an instant. Uses a fixed offset so the instant is kept to the second. */
export function toBirth(m: Moment): Birth {
  const off = offsetOf(m);
  return off % 60 === 0
    ? { ...birthAt(m, localOf(m)), timeMode: 'manual', offsetMinutes: off / 60 }
    : { ...birthAt(m, civilDate(m.jd, cal(m.jd))), timeMode: 'manual' };
}

/** Moves the clock by whole units. Days and longer keep the local clock time. */
export function step(m: Moment, unit: Unit, n: number): Moment {
  if (unit === 'minute' || unit === 'hour') return { ...m, jd: m.jd + n / (unit === 'hour' ? 24 : 1440) };
  const c = localOf(m), jdLocal = julianDay(c.year, c.month, c.day, cal(m.jd));
  let d: { year: number; month: number; day: number };
  if (unit === 'day' || unit === 'week') { const j = jdLocal + n * (unit === 'week' ? 7 : 1), { year, month, day } = civilDate(j, cal(j)); d = { year, month, day }; }
  else {
    const months = c.year * 12 + c.month - 1 + n * (unit === 'year' ? 12 : 1), year = Math.floor(months / 12), month = months - year * 12 + 1;
    const k = year * 100 + month >= 158210 ? 'gregorian' : 'julian';
    const last = julianDay(month === 12 ? year + 1 : year, month === 12 ? 1 : month + 1, 1, k) - julianDay(year, month, 1, k);
    d = { year, month, day: Math.min(c.day, last) };
  }
  return { ...m, jd: jdFromLocal(m, { ...c, ...d }) };
}
