import { describe, expect, it } from 'vitest';
import { spread } from '@/components/Wheel';
import { parseCoord } from '@/lib/client';
import { fmtUtc, inSign, dms } from '@/lib/format';

describe('formatting and input', () => {
  it('reads coordinates', () => {
    expect(parseCoord('28n39', 'lat')).toBeCloseTo(28.65);
    expect(parseCoord('73W29', 'lon')).toBeCloseTo(-73.4833, 3);
    expect(parseCoord('-33.9', 'lat')).toBe(-33.9);
    for (const bad of ['', '91', '28n61', 'abc', '28e39']) expect(parseCoord(bad, 'lat'), bad).toBeNull();
  });
  it('never rounds into the next sign', () => {
    expect(inSign(29.99999)).toMatchObject({ name: 'aries', deg: 29, min: 59, sec: 59 });
    expect(inSign(359.9999999999)).toMatchObject({ name: 'aries', deg: 0 });
    expect(dms(-0.5, true)).toBe('-0°30′00″');
  });
  it('formats dates', () => { expect(fmtUtc('1985-02-11 01:00:00')).toBe('11-Feb-1985 01:00:00'); expect(fmtUtc('-43-03-15 01:00:00')).toBe('15-Mar-44 BC 01:00:00'); });
  it('spreads crowded planets', () => {
    const r = spread([10, 11, 12, 359, 1], 7).sort((a, b) => a - b);
    for (let i = 0; i < r.length; i++) expect((r[(i + 1) % 5] - r[i] + 360) % 360).toBeGreaterThan(6.8);
  });
});
