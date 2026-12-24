import { z } from 'zod';
import { STEP_UNITS, curveRunSchema } from '@/lib/astro/curves';
import { curveData, scan, timeline, transitTrack } from '@/lib/astro/scan';
import { ANGLES, ASPECT_KEYS, BODY_KEYS, birthSchema, momentSchema, placeSchema, settingsSchema, type PointKey } from '@/lib/astro/types';
import { body, route } from '@/lib/server/http';

const bodyKey = z.enum(BODY_KEYS), point = z.enum([...BODY_KEYS, ...Object.keys(ANGLES)] as [PointKey, ...PointKey[]]);
const base = { birth: birthSchema, relocate: placeSchema.nullable(), when: momentSchema, settings: settingsSchema };
const input = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('scan'), ...base, options: z.object({
    methods: z.array(z.enum(['TR', 'SP', 'SA', 'TP', 'PF', 'SD', 'PD'])).min(1, 'Choose at least one method').max(7), points: z.array(bodyKey).min(1, 'Choose at least one moving point').max(20), angles: z.boolean(),
    natal: z.array(point).max(25), aspects: z.array(z.enum(ASPECT_KEYS)).max(11), signs: z.boolean(), houses: z.boolean(), stations: z.boolean(), months: z.number().int().min(1).max(600),
  }) }),
  z.object({ kind: z.literal('timeline'), ...base, key: bodyKey, aspect: z.enum(ASPECT_KEYS), natal: point, orb: z.number().min(0.1).max(15) }),
  z.object({ kind: z.literal('track'), when: momentSchema, settings: settingsSchema, unit: z.enum(STEP_UNITS), every: z.number().int().min(1).max(100), count: z.number().int().min(1).max(400), points: z.array(bodyKey).min(1).max(20) }),
  z.object({ kind: z.literal('curves'), run: curveRunSchema }),
]);
export const POST = route(async (req) => {
  const b = await body(req, input);
  switch (b.kind) {
    case 'scan': return scan(b.birth, b.relocate, b.when, b.options, b.settings);
    case 'timeline': return timeline(b.birth, b.relocate, b.when, b.key, b.aspect, b.natal, b.orb, b.settings);
    case 'track': return transitTrack(b.when, b.unit, b.every, b.count, b.points, b.settings);
    case 'curves': return curveData(b.run);
  }
});
