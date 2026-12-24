import type { Birth } from './types';

export class BirthDataError extends Error {}

/** Julian day at 0h plus day fraction, for a civil date in the given calendar (Meeus, Astronomical Algorithms, ch. 7). */
export function julianDay(y: number, m: number, d: number, cal: 'gregorian' | 'julian'): number {
  if (m <= 2) { y -= 1; m += 12; }
  const a = Math.floor(y / 100);
  const b = cal === 'gregorian' ? 2 - a + Math.floor(a / 4) : 0;
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + b - 1524.5;
}

export function civilDate(jd: number, cal: 'gregorian' | 'julian') {
  // Round to the nearest second first so 59.9999 s never appears.
  const total = Math.round((jd + 0.5) * 86400);
  const z = Math.floor(total / 86400);
  const secs = total - z * 86400;
  let a = z;
  if (cal === 'gregorian') { const al = Math.floor((z - 1867216.25) / 36524.25); a = z + 1 + al - Math.floor(al / 4); }
  const b = a + 1524, c = Math.floor((b - 122.1) / 365.25), d = Math.floor(365.25 * c), e = Math.floor((b - d) / 30.6001);
  const month = e < 14 ? e - 1 : e - 13;
  return {
    year: month > 2 ? c - 4716 : c - 4715, month, day: b - d - Math.floor(30.6001 * e),
    hour: Math.floor(secs / 3600), minute: Math.floor((secs % 3600) / 60), second: secs % 60,
  };
}

const JD_UNIX = 2440587.5;
const formatters = new Map<string, Intl.DateTimeFormat>();

/** Offset from UTC in seconds (east positive) in force in an IANA zone at an instant. */
export function zoneOffset(tz: string, ms: number): number {
  let f = formatters.get(tz);
  if (!f) {
    try {
      f = new Intl.DateTimeFormat('en-US', {
        timeZone: tz, hourCycle: 'h23', era: 'short', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
      });
    } catch { throw new BirthDataError(`Unknown time zone "${tz}"`); }
    formatters.set(tz, f);
  }
  const p: Record<string, string> = {};
  const whole = Math.floor(ms / 1000) * 1000;
  for (const x of f.formatToParts(whole)) p[x.type] = x.value;
  const year = p.era.startsWith('B') ? 1 - Number(p.year) : Number(p.year);
  const jd = julianDay(year, Number(p.month), Number(p.day), 'gregorian');
  const local = (jd - JD_UNIX) * 86400 + Number(p.hour) * 3600 + Number(p.minute) * 60 + Number(p.second);
  return Math.round(local - whole / 1000);
}

/** Same, with local mean time of the place itself before standard time was introduced. */
export function offsetAt(tz: string, ms: number, lon: number): number {
  const o = zoneOffset(tz || 'UTC', ms);
  return o % 900 !== 0 && o === zoneOffset(tz || 'UTC', -6e12) ? Math.round(lon * 240) : o;
}

const hms = (s: number) => {
  const a = Math.abs(Math.round(s)), h = Math.floor(a / 3600), m = Math.floor((a % 3600) / 60), x = a % 60;
  return `${s < 0 ? '-' : '+'}${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}${x ? ':' + String(x).padStart(2, '0') : ''}`;
};

export type Resolved = {
  jdUt: number; offsetSeconds: number; offsetLabel: string; calendar: 'gregorian' | 'julian'; ambiguous: boolean; warnings: string[];
};

/**
 * Converts entered birth data to a Julian day in Universal Time.
 * `latToLmt` converts a Julian day in local apparent time to local mean time.
 */
export function resolveTime(b: Birth, latToLmt: (jd: number, lon: number) => number): Resolved {
  const warnings: string[] = [];
  const isGregorian = b.year * 10000 + b.month * 100 + b.day >= 15821015;
  const calendar = b.calendar === 'auto' ? (isGregorian ? 'gregorian' : 'julian') : b.calendar;
  const [h, mi, s] = b.timeKnown ? [b.hour, b.minute, b.second] : [12, 0, 0];
  const day0 = julianDay(b.year, b.month, b.day, calendar);
  const back = civilDate(day0, calendar);
  if (back.month !== b.month || back.day !== b.day) throw new BirthDataError('That date does not exist in the chosen calendar');
  const local = day0 + (h * 3600 + mi * 60 + s) / 86400;
  const lmt = Math.round(b.lon * 240);
  const done = (jdLocal: number, off: number, label: string, ambiguous = false): Resolved =>
    ({ jdUt: jdLocal - off / 86400, offsetSeconds: off, offsetLabel: label, calendar, ambiguous, warnings });

  if (b.timeMode === 'lmt') return done(local, lmt, `LMT ${hms(lmt)}`);
  if (b.timeMode === 'lat') {
    const mean = latToLmt(local, b.lon);
    const eq = Math.round((local - mean) * 86400);
    return done(local, lmt + eq, `LAT ${hms(lmt + eq)}`);
  }
  if (b.timeMode === 'manual') { const o = Math.round(b.offsetMinutes * 60); return done(local, o, `UTC${hms(o)}`); }

  if (!b.tz) throw new BirthDataError('Choose a place from the list, or enter the time difference manually');
  const asUtc = Math.round((local - JD_UNIX) * 86400) * 1000;
  // The zone's first recorded offset is the mean time of its main city: use the birthplace's own mean time instead.
  const first = zoneOffset(b.tz, -6e12);
  const isLmt = (o: number) => o === first && o % 900 !== 0;
  const candidates = [...new Set([-1, 0, 1].map((d) => zoneOffset(b.tz, asUtc + d * 86400000)))];
  const valid = candidates.filter((o) => zoneOffset(b.tz, asUtc - o * 1000) === o).sort((x, y) => y - x);
  let off: number, ambiguous = false;
  if (valid.length === 0) {
    off = zoneOffset(b.tz, asUtc - 86400000);
    warnings.push('This clock time was skipped when clocks went forward. The offset in force just before the change is used.');
  } else {
    ambiguous = valid.length > 1;
    off = ambiguous && b.secondOccurrence ? valid[1] : valid[0];
    if (ambiguous) warnings.push(`This clock time occurred twice because clocks went back. The ${b.secondOccurrence ? 'second' : 'first'} occurrence is used.`);
  }
  if (isLmt(off)) return done(local, lmt, `LMT ${hms(lmt)}`, ambiguous);
  if (b.year < 1970) warnings.push('Time zone records before 1970 can be incomplete for some places. Check the time difference against a local source.');
  return done(local, off, `UTC${hms(off)}`, ambiguous);
}
