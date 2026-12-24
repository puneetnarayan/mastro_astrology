import { z } from 'zod';

export const BODIES = {
  sun: { label: 'Sun', short: 'Su', id: 0, speed: 'fast' },
  moon: { label: 'Moon', short: 'Mo', id: 1, speed: 'fast' },
  mercury: { label: 'Mercury', short: 'Me', id: 2, speed: 'fast' },
  venus: { label: 'Venus', short: 'Ve', id: 3, speed: 'fast' },
  mars: { label: 'Mars', short: 'Ma', id: 4, speed: 'mars' },
  jupiter: { label: 'Jupiter', short: 'Ju', id: 5, speed: 'medium' },
  saturn: { label: 'Saturn', short: 'Sa', id: 6, speed: 'medium' },
  uranus: { label: 'Uranus', short: 'Ur', id: 7, speed: 'slow' },
  neptune: { label: 'Neptune', short: 'Ne', id: 8, speed: 'slow' },
  pluto: { label: 'Pluto', short: 'Pl', id: 9, speed: 'slow' },
  node: { label: 'North Node', short: 'NN', id: 11, speed: 'medium' },
  southNode: { label: 'South Node', short: 'SN', id: 11, speed: 'medium' },
  lilith: { label: 'Black Moon', short: 'BM', id: 12, speed: 'fast' },
  chiron: { label: 'Chiron', short: 'Ch', id: 15, speed: 'slow' },
  pholus: { label: 'Pholus', short: 'Ph', id: 16, speed: 'slow' },
  ceres: { label: 'Ceres', short: 'Ce', id: 17, speed: 'fast' },
  pallas: { label: 'Pallas', short: 'Pa', id: 18, speed: 'fast' },
  juno: { label: 'Juno', short: 'Jn', id: 19, speed: 'fast' },
  vesta: { label: 'Vesta', short: 'Vs', id: 20, speed: 'fast' },
} as const;
export type BodyKey = keyof typeof BODIES;
export const BODY_KEYS = Object.keys(BODIES) as [BodyKey, ...BodyKey[]];

export const ANGLES = {
  asc: { label: 'Ascendant', short: 'Asc' },
  mc: { label: 'Midheaven', short: 'MC' },
  vertex: { label: 'Vertex', short: 'Vx' },
} as const;
export type AngleKey = keyof typeof ANGLES;
export type PointKey = BodyKey | AngleKey;
export const pointLabel = (k: PointKey) => (k in BODIES ? BODIES[k as BodyKey] : ANGLES[k as AngleKey]).label;
export const pointShort = (k: PointKey) => (k in BODIES ? BODIES[k as BodyKey] : ANGLES[k as AngleKey]).short;

export const SIGNS = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'] as const;
export const signName = (i: number) => SIGNS[i][0].toUpperCase() + SIGNS[i].slice(1);

export const HOUSE_SYSTEMS = {
  P: 'Placidus', K: 'Koch', O: 'Porphyry', R: 'Regiomontanus', C: 'Campanus', A: 'Equal (Ascendant)', D: 'Equal (MC)',
  V: 'Vehlow equal', W: 'Whole sign', N: 'Whole sign (Aries = 1)', B: 'Alcabitius', M: 'Morinus', T: 'Topocentric (Polich-Page)',
  X: 'Meridian (axial rotation)', H: 'Horizontal (azimuthal)', U: 'Krusinski', S: 'Sripati', Y: 'APC houses',
} as const;
export type HouseSystem = keyof typeof HOUSE_SYSTEMS;

/** Swiss Ephemeris SE_SIDM_* numbers. */
export const AYANAMSHAS = {
  0: 'Fagan/Bradley', 1: 'Lahiri', 3: 'Raman', 5: 'Krishnamurti', 7: 'Yukteshwar', 8: 'J. N. Bhasin', 2: 'De Luce', 4: 'Usha/Shashi', 6: 'Djwhal Khul',
} as const;

export const ASPECTS = {
  conjunction: { label: 'Conjunction', angle: 0, nature: 'N' },
  semisextile: { label: 'Semisextile', angle: 30, nature: 'H' },
  semisquare: { label: 'Semisquare', angle: 45, nature: 'D' },
  sextile: { label: 'Sextile', angle: 60, nature: 'H' },
  quintile: { label: 'Quintile', angle: 72, nature: 'H' },
  square: { label: 'Square', angle: 90, nature: 'D' },
  trine: { label: 'Trine', angle: 120, nature: 'H' },
  sesquiquadrate: { label: 'Sesquiquadrate', angle: 135, nature: 'D' },
  biquintile: { label: 'Biquintile', angle: 144, nature: 'H' },
  quincunx: { label: 'Quincunx', angle: 150, nature: 'D' },
  opposition: { label: 'Opposition', angle: 180, nature: 'D' },
} as const;
export type AspectKey = keyof typeof ASPECTS;
export const ASPECT_KEYS = Object.keys(ASPECTS) as [AspectKey, ...AspectKey[]];

const int = (min: number, max: number) => z.number().int().min(min).max(max);

/** Birth data exactly as the user entered it. */
export const birthSchema = z.object({
  /** Astronomical year numbering: 0 = 1 BC. */
  year: int(-2999, 2999),
  month: int(1, 12),
  day: int(1, 31),
  hour: int(0, 23),
  minute: int(0, 59),
  second: int(0, 59),
  timeKnown: z.boolean(),
  calendar: z.enum(['auto', 'gregorian', 'julian']),
  /** zone: automatic from the IANA database; lmt/lat: from longitude; manual: offsetMinutes east of Greenwich. */
  timeMode: z.enum(['zone', 'lmt', 'lat', 'manual']),
  offsetMinutes: z.number().min(-960).max(960),
  /** Take the later instant when clocks went back and the time occurred twice. */
  secondOccurrence: z.boolean(),
  place: z.string().trim().max(120),
  tz: z.string().max(64),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});
export type Birth = z.infer<typeof birthSchema>;

const orbs = z.object(Object.fromEntries(ASPECT_KEYS.map((k) => [k, z.object({ show: z.boolean(), orb: z.number().min(0).max(15) })])) as
  Record<AspectKey, z.ZodObject<{ show: z.ZodBoolean; orb: z.ZodNumber }>>);

export const settingsSchema = z.object({
  houseSystem: z.enum(Object.keys(HOUSE_SYSTEMS) as [HouseSystem, ...HouseSystem[]]),
  zodiac: z.enum(['tropical', 'sidereal']),
  ayanamsha: z.number().int().refine((n) => n in AYANAMSHAS, 'Unknown ayanamsha'),
  trueNode: z.boolean(),
  trueLilith: z.boolean(),
  bodies: z.array(z.enum(BODY_KEYS)),
  vertex: z.boolean(),
  /** angle: orb depends on the aspect only; planet: multiplied by the factor of the slower point. */
  orbMode: z.enum(['angle', 'planet']),
  factors: z.object({ fast: z.number().min(0).max(2), mars: z.number().min(0).max(2), medium: z.number().min(0).max(2), slow: z.number().min(0).max(2) }),
  orbs,
  ascLeft: z.boolean(),
  fullHouseLines: z.boolean(),
  showAspects: z.boolean(),
  theme: z.enum(['auto', 'light', 'dark']),
});
export type Settings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: Settings = {
  houseSystem: 'P', zodiac: 'tropical', ayanamsha: 1, trueNode: false, trueLilith: false,
  bodies: ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'node', 'chiron'],
  vertex: false, orbMode: 'angle', factors: { fast: 1, mars: 0.9, medium: 0.75, slow: 0.5 },
  orbs: {
    conjunction: { show: true, orb: 8 }, semisextile: { show: false, orb: 2 }, semisquare: { show: true, orb: 2 },
    sextile: { show: true, orb: 5 }, quintile: { show: false, orb: 1.5 }, square: { show: true, orb: 7 }, trine: { show: true, orb: 7 },
    sesquiquadrate: { show: true, orb: 2 }, biquintile: { show: false, orb: 1.5 }, quincunx: { show: true, orb: 3 }, opposition: { show: true, orb: 8 },
  },
  ascLeft: true, fullHouseLines: false, showAspects: true, theme: 'auto',
};

export type Point = {
  key: PointKey; lon: number; lat: number; ra: number; dec: number; dist: number | null; speed: number;
  /** 1-12, or null when the birth time is unknown. */
  house: number | null;
};
export type Aspect = { a: PointKey; b: PointKey; type: AspectKey; angle: number; orb: number; applying: boolean | null };
export type TimeInfo = {
  jdUt: number; utc: string; offsetSeconds: number; offsetLabel: string; calendar: 'gregorian' | 'julian'; ambiguous: boolean;
};
export type ChartResult = {
  time: TimeInfo; points: Point[]; cusps: number[] | null; asc: number | null; mc: number | null;
  siderealTime: number; ayanamsha: number | null; aspects: Aspect[]; warnings: string[];
};

export const norm360 = (x: number) => ((x % 360) + 360) % 360;
/** Shortest signed arc from a to b, in (-180, 180]. */
export const arc = (a: number, b: number) => { const d = norm360(b - a); return d > 180 ? d - 360 : d; };
