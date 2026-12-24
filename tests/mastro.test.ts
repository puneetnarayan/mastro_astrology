/** Results printed in the screenshots of Mastro 8.0.2's own user guide, compared with ours. Pages are those of the English guide. */
import { describe, expect, it } from 'vitest';
import { computeChart, frameAt } from '@/lib/astro/engine';
import { DOMINANCE, TERMS, almuten, dominance, firdar } from '@/lib/astro/analysis';
import { returnReport } from '@/lib/astro/forecast';
import { directArc } from '@/lib/astro/primary';
import { DEFAULT_SETTINGS as S, norm360, type Point, type PointKey } from '@/lib/astro/types';
import { birth } from './helpers';

const day = (jd: number, hours = 0) => new Date((jd + hours / 24 - 2440587.5) * 864e5).toISOString().slice(0, 16);
const lon = (d: number, sign: number, m: number, s: number) => sign * 30 + d + m / 60 + s / 3600;
/** The guide does not state the birth data: moment and place were fitted to the return on page 34 and the directions on page 31, and explain both. */
const PARIS = { place: 'Paris', lat: 48.8667, lon: 2.3333 }, B = birth({ year: 1967, month: 4, day: 5, hour: 15, minute: 21, second: 45, ...PARIS });

describe("agreement with the tables in Mastro's guide", () => {
  it('annual directions (page 34)', () => {
    const r = returnReport(B, null, 2026, false, { ...PARIS, tz: 'Europe/Paris' }, 'mc', S);
    // The heading is in summer time, the table in standard time.
    expect([day(r.jd, 2), day(r.next, 2)]).toEqual(['2026-04-05T00:17', '2027-04-05T05:54']); expect(r.total).toBeCloseTo(446 + 28 / 60, 1);
    const rows = `04-07 neptune saturn;04-10 mars neptune;04-12 mercury mars;04-12 saturn sun;04-13 mars saturn;04-13 node mercury;04-15 neptune sun;04-17 mercury neptune;04-20 mercury saturn;04-20 mars sun;11-11 jupiter sun;11-18 uranus node;11-26 uranus mercury;11-28 sun pluto;11-28 jupiter venus;12-04 uranus mars;12-05 saturn pluto;12-06 venus node;12-08 neptune pluto;12-09 uranus neptune;02-18 saturn venus;02-19 pluto node;02-21 neptune venus;02-24 node sun;02-26 mars venus;02-27 pluto mercury;03-01 sun uranus;03-04 uranus jupiter;03-05 mercury venus;03-07 pluto mars`.split(';');
    const theirs = r.hits.filter((h) => ![h.a, h.b].some((k) => ['asc', 'mc', 'chiron', 'moon'].includes(k))); expect(theirs).toHaveLength(126);
    const ours = new Set(r.hits.map((h) => `${day(h.jd, 1).slice(5, 10)} ${h.a} ${h.b}`)); expect(rows.filter((x) => !ours.has(x))).toEqual([]);
  });
  it('primary directions, semi-arc in mundo (page 31): conjunctions, the Descendant and these aspects', () => {
    // The other 16 of the 26 visible rows (all aspects with Venus or Saturn, except conjunctions, and Jupiter to Mercury, marked converse there) do not follow this formula.
    const c = computeChart(B, S), f = frameAt(c.time.jdUt, B.lat, B.lon, S), at = (k: PointKey) => { const p = c.points.find((x) => x.key === k)!; return { ra: p.ra, dec: p.dec }; };
    for (const [p, dir, a, q, x] of [['mercury', 'D', 120, 'mars', 11.282], ['mars', 'C', 120, 'mercury', 12.706], ['saturn', 'C', 0, 'sun', 13.288], ['sun', 'D', 0, 'saturn', 14.363], ['mars', 'C', 120, 'jupiter', 15.508], ['mars', 'D', 120, 'moon', 16.036], ['mars', 'C', 90, 'moon', 17.337], ['mercury', 'C', 45, 'moon', 17.507], ['moon', 'C', 120, 'mars', 17.611]] as [PointKey, string, number, PointKey, number][]) {
      const arcs = [a, -a].map((s) => directArc(at(p), at(q), f.armc, B.lat, 'semiarc', s)!).map((d) => (dir === 'C' ? norm360(-d) : d)); expect(Math.min(...arcs.map((d) => Math.abs(d - x))), `${p} ${a} ${q}`).toBeLessThan(0.02);
    }
    const asc = at('asc'), desc = { ra: norm360(asc.ra + 180), dec: -asc.dec }; expect(Math.abs(directArc(at('mercury'), desc, f.armc, B.lat, 'semiarc')! - 5.953)).toBeLessThan(0.02);
  });
  it('Firdar of a night birth (page 47)', () => {
    const l = firdar(2441544.9, false).slice(0, 6), subs = l.flatMap((p) => p.sub.map((q) => ({ m: p.lord, q: q.lord, t: q.start })));
    for (const [m, q, d] of [['moon', 'saturn', '1973-11-27'], ['moon', 'mercury', '1980-05-02'], ['saturn', 'saturn', '1981-08-15'], ['saturn', 'moon', '1991-01-18'], ['jupiter', 'jupiter', '1992-08-15'], ['jupiter', 'saturn', '2002-11-27'], ['venus', 'venus', '2021-08-15'], ['venus', 'jupiter', '2026-03-11'], ['venus', 'mars', '2027-05-02']]) {
      const s = subs.find((x) => x.m === m && x.q === q)!; expect(Math.abs(s.t - (Date.parse(d) / 864e5 + 2440587.5)), `${m} ${q}`).toBeLessThan(2);
    }
  });
  it('Almuten of two night charts (pages 48 and 128)', () => {
    const run = (sun: number, moon: number, asc: number, syzygy: number, terms: keyof typeof TERMS) => almuten([['sun', sun], ['moon', moon], ['asc', asc]].map(([key, x]) => ({ key, lon: x })) as Point[], Array.from({ length: 12 }, (_, i) => norm360(asc + i * 30)), false, syzygy, null, null, { terms, allTriplicity: false });
    const table = (r: ReturnType<typeof run>) => [...r.rows.map((x) => x.points), Object.fromEntries(r.scores.map((x) => [x.key, x.total]))].map((p) => ['saturn', 'jupiter', 'mars', 'sun', 'venus', 'mercury', 'moon'].map((k) => (p as Record<string, number>)[k]).join(' '));
    const a = run(lon(22, 4, 39, 22), lon(4, 7, 46, 11), lon(8, 3, 33, 48), lon(16, 4, 43, 0), 'egyptian');
    expect(a.rows[3].lon).toBeCloseTo(lon(26, 0, 26, 59), 3); expect(table(a)).toEqual(['0 3 1 5 0 2 0', '0 0 11 0 0 0 0', '0 4 3 0 3 0 5', '2 3 5 4 1 0 0', '2 4 0 5 0 0 0', '4 14 20 14 4 2 5']); expect(a.scores[0].key).toBe('mars');
    const b = run(lon(14, 1, 47, 54), lon(23, 8, 12, 23), lon(23, 10, 17, 6), lon(11, 7, 47, 46), 'ptolemaic');
    expect(b.rows[3].lon).toBeCloseTo(lon(14, 3, 52, 38), 2); expect(table(b)).toEqual(['0 0 0 0 5 2 8', '3 8 0 0 0 0 0', '5 2 0 0 0 3 1', '0 4 3 0 0 3 5', '0 2 8 1 0 0 0', '8 16 11 1 5 8 14']); expect(b.scores[0].key).toBe('jupiter');
  });
  it('dominance of Claudio Abbado (page 87)', () => {
    // The guide does not state the birth time. Every mark is met from 00:54 to 01:10 UT, so the middle of that span is used.
    const c = computeChart(birth({ year: 1933, month: 6, day: 26, hour: 1, minute: 2, lat: 45.4667, lon: 9.2 }), S), r = dominance(c.points, c.cusps), z = computeChart(birth({ year: 1933, month: 6, day: 26, hour: 1, minute: 2, lat: 45.4667, lon: 9.2 }), { ...S, zodiac: 'sidereal' });
    expect(r.filter((x) => x.score).map((x) => [x.key, x.score, Math.round(x.share * 100)])).toEqual([['venus', 20.5, 23], ['pluto', 18.1, 20], ['mercury', 16.5, 18], ['saturn', 13, 14], ['mars', 12.9, 14], ['uranus', 5.3, 6], ['jupiter', 4.7, 5]]);
    expect(DOMINANCE).toHaveLength(7); expect(dominance(z.points, z.cusps, z.ayanamsha!)).toEqual(r);
  });
  it('terms of Ptolemy, as Lilly prints them, cover each sign with five rulers', () => { const sum: Record<string, number> = {}; for (const t of TERMS.ptolemaic) { let p = 0; for (const x of t) { sum[x.ruler] = (sum[x.ruler] ?? 0) + x.end - p; p = x.end; } expect(p).toBe(30); expect(new Set(t.map((x) => x.ruler)).size).toBe(5); } expect(sum).toEqual({ jupiter: 80, venus: 82, mercury: 76, mars: 65, saturn: 57 }); });
});
