import { z } from 'zod';
import { localOf, offsetOf, step, type Unit } from '@/lib/astro/moment';
import { dayData, eclipses, ephemeris, lunations, nodes, planes, stars, uranian } from '@/lib/astro/sky';
import { ANGLES, BODY_KEYS, momentSchema, settingsSchema, type PointKey } from '@/lib/astro/types';
import { body, route } from '@/lib/server/http';

const input = z.object({
  at: momentSchema, settings: settingsSchema,
  tool: z.discriminatedUnion('kind', [
    z.object({ kind: z.enum(['day', 'nodes', 'stars', 'uranian']) }),
    z.object({ kind: z.literal('planes'), points: z.array(z.object({ key: z.enum([...BODY_KEYS, ...Object.keys(ANGLES)] as [PointKey, ...PointKey[]]), ra: z.number(), dec: z.number(), dist: z.number().nullable(), speed: z.number() })).max(40) }),
    z.object({ kind: z.literal('lunations'), years: z.number().int().min(1).max(2) }),
    z.object({ kind: z.literal('eclipses'), type: z.enum(['solar', 'lunar']), count: z.number().int().min(1).max(50), back: z.boolean() }),
    z.object({ kind: z.literal('ephemeris'), unit: z.enum(['hour', 'day', 'week', 'month', 'year']), count: z.number().int().min(1).max(400), helio: z.boolean() }),
  ]),
});
export const POST = route(async (req) => {
  const { at, settings: s, tool: t } = await body(req, input);
  const midnight = () => { const c = localOf(at); return at.jd - (c.hour * 3600 + c.minute * 60 + c.second) / 86400; };
  switch (t.kind) {
    case 'day': return dayData(at, midnight(), offsetOf(at) / 86400, s);
    case 'planes': return planes(at, t.points);
    case 'nodes': return nodes(at.jd, s);
    case 'stars': return stars(at.jd, s);
    case 'uranian': return uranian(at.jd, s);
    case 'lunations': return lunations(at.jd, step(at, 'year', t.years).jd, s);
    case 'eclipses': return eclipses(t.type, at.jd, t.count, t.back, s);
    case 'ephemeris': return ephemeris(Array.from({ length: t.count }, (_, i) => step(at, t.unit as Unit, i).jd), t.helio, s);
  }
});
