import { describe, expect, it } from 'vitest';
import { civilDate, julianDay, resolveTime, zoneOffset } from '@/lib/astro/time';
import { birth } from './helpers';

const res = (o: Parameters<typeof birth>[0]) => resolveTime(birth(o), (jd) => jd);

describe('julian day', () => {
  it('matches published values', () => {
    expect(julianDay(2000, 1, 1, 'gregorian')).toBe(2451544.5);
    expect(julianDay(1582, 10, 15, 'gregorian')).toBe(2299160.5);
    expect(julianDay(1582, 10, 4, 'julian')).toBe(2299159.5);
    expect(julianDay(-4712, 1, 1, 'julian')).toBe(-0.5);
  });
  it('round-trips', () => {
    for (const cal of ['gregorian', 'julian'] as const) for (let y = -2990; y < 2990; y += 37) for (const [m, d] of [[1, 1], [2, 28], [3, 1], [12, 31]])
      expect(civilDate(julianDay(y, m, d, cal), cal)).toMatchObject({ year: y, month: m, day: d, hour: 0 });
  });
});

describe('time zones', () => {
  it('India today and in wartime', () => {
    expect(res({ year: 1985, tz: 'Asia/Kolkata' }).offsetSeconds).toBe(19800);
    expect(res({ year: 1943, tz: 'Asia/Kolkata' }).offsetSeconds).toBe(23400);
  });
  it('summer time', () => {
    expect(res({ month: 7, tz: 'America/New_York' }).offsetSeconds).toBe(-14400);
    expect(res({ month: 1, tz: 'America/New_York' }).offsetSeconds).toBe(-18000);
  });
  it('repeated and skipped hours', () => {
    const fall = { year: 2020, month: 11, day: 1, hour: 1, minute: 30, tz: 'America/New_York' };
    expect(res(fall)).toMatchObject({ ambiguous: true, offsetSeconds: -14400 });
    expect(res({ ...fall, secondOccurrence: true }).offsetSeconds).toBe(-18000);
    const spring = res({ year: 2020, month: 3, day: 8, hour: 2, minute: 30, tz: 'America/New_York' });
    expect(spring.offsetSeconds).toBe(-18000);
    expect(spring.warnings.join()).toMatch(/skipped/);
  });
  it('uses the birthplace mean time before standard time', () => {
    const r = res({ year: 1850, tz: 'America/New_York', lon: -80 });
    expect(r.offsetSeconds).toBe(-19200);
    expect(r.offsetLabel).toMatch(/^LMT/);
  });
  it('BC dates', () => expect(zoneOffset('UTC', -8e13)).toBe(0));
});

describe('validation and calendars', () => {
  it('rejects impossible dates', () => {
    expect(() => res({ year: 2023, month: 2, day: 29 })).toThrow(/does not exist/);
    expect(() => res({ tz: '' })).toThrow(/Choose a place/);
    expect(() => res({ tz: 'Mars/Base' })).toThrow(/Unknown time zone/);
  });
  it('picks the calendar by date', () => {
    expect(res({ year: 1500 }).calendar).toBe('julian');
    expect(res({ year: 1600 }).calendar).toBe('gregorian');
    expect(res({ year: 1700, month: 2, day: 29, calendar: 'julian' }).calendar).toBe('julian');
  });
});
