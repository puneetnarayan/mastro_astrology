/** Original interpretation texts and keywords. Nothing here comes from Mastro. */
import type { PointKey } from '../astro/types';

/** Keywords by family. Words of one family are close in meaning: the synthesis tree puts them under the strongest one. */
const FAMILIES: Record<string, string> = {
  action: 'energy, initiative, courage, enthusiasm, impatience',
  self: 'confidence, pride, generosity, leadership, showmanship, presence',
  stability: 'patience, endurance, practicality, comfort, stubbornness, resources, property',
  discipline: 'responsibility, method, caution, reserve, delay, service, routine',
  mind: 'curiosity, analysis, expression, learning, wit, criticism, restlessness',
  feeling: 'sensitivity, memory, moods, protection, intuition, home, family',
  bond: 'affection, harmony, charm, cooperation, tact, dependence, pleasure',
  freedom: 'independence, originality, change, surprise, rebellion, innovation',
  dream: 'imagination, creativity, compassion, idealism, confusion, escape, solitude',
  depth: 'intensity, transformation, passion, control, secrecy, investigation',
  growth: 'optimism, opportunity, vision, travel, faith, excess',
  ambition: 'ambition, success, reputation, career, organisation',
  tension: 'conflict, frustration, anger, pressure, separation, doubt',
  social: 'friendship, community, encounters',
  repair: 'vulnerability, healing, guidance',
};
/** Every standard keyword with its family. */
export const WORDS: Record<string, string> = Object.fromEntries(Object.entries(FAMILIES).flatMap(([family, l]) => l.split(', ').map((w) => [w, family])));

export const DOMAIN: Partial<Record<PointKey, string>> = {
  sun: 'identity and will', moon: 'feelings and habits', mercury: 'thinking and speech',
  venus: 'love and taste', mars: 'drive and desire', jupiter: 'growth and trust',
  saturn: 'limits and duty', uranus: 'the need for freedom', neptune: 'dreams and ideals',
  pluto: 'power and deep change', node: 'the path of growth', chiron: 'old wounds and what they teach',
  asc: 'the way of meeting the world', mc: 'aims and public role',
};
/** What a transit of this planet does. */
export const MOVER: Partial<Record<PointKey, string>> = {
  sun: 'A few days of attention', moon: 'A few hours of feeling', mercury: 'A short spell of news and talk',
  venus: 'A short spell of ease and contact', mars: 'A burst of drive', jupiter: 'A phase of growth',
  saturn: 'A phase of testing and building', uranus: 'A long phase of change', neptune: 'A long phase of dissolving and dreaming',
  pluto: 'A long phase of deep renewal', node: 'A phase of meetings', chiron: 'A phase of repair',
};
/** Signs, Aries to Pisces: how a planet acts there, then its keywords. */
export const SIGN_TEXT: readonly (readonly [string, string])[] = [
  ['a direct start, a taste for being first, little patience with delay', 'initiative courage energy impatience'],
  ['a steady pace, loyalty to what is proven, pleasure in simple things', 'patience comfort practicality stubbornness'],
  ['quick links between ideas, a need for variety, ease with words', 'curiosity expression wit restlessness'],
  ['care for what is close, a long memory, a shell when hurt', 'sensitivity protection family moods'],
  ['warmth, a wish to be seen, loyalty from the heart', 'confidence generosity pride showmanship'],
  ['attention to detail, a wish to be useful, a sharp eye for faults', 'analysis method service criticism'],
  ['a search for balance, thought for the other side, reluctance to choose', 'harmony cooperation tact dependence'],
  ['strong feeling kept inside, all or nothing, a search for what is hidden', 'intensity passion secrecy investigation'],
  ['a wide view, frank speech, a need for space and meaning', 'optimism vision travel enthusiasm'],
  ['a long view, self-control, respect for what is earned', 'ambition responsibility endurance reserve'],
  ['distance and clear principles, friendship before habit, ideas ahead of their time', 'originality independence community innovation'],
  ['open borders, sympathy, a tendency to drift', 'compassion imagination intuition confusion'],
];
export const HOUSE_TEXT: readonly (readonly [string, string])[] = [
  ['the body, first impressions and personal choices', 'presence confidence initiative'],
  ['money, possessions and self-worth', 'resources practicality property'],
  ['talk, study, brothers, sisters and short trips', 'expression curiosity learning'],
  ['home, parents and private roots', 'home family memory'],
  ['play, romance, children and creative work', 'creativity pleasure showmanship'],
  ['daily work, health habits and service', 'routine method service'],
  ['partners, contracts and open rivals', 'cooperation encounters harmony'],
  ['shared resources, crises and deep bonds', 'transformation intensity secrecy'],
  ['long journeys, higher study and beliefs', 'travel vision learning'],
  ['career, standing and public duty', 'career reputation ambition'],
  ['friends, groups and plans', 'friendship community vision'],
  ['solitude, hidden work and the inner life', 'solitude compassion intuition'],
];
/** Two planets: keywords when they agree, then when they pull apart. */
const PAIR = `sun-moon harmony confidence family|doubt moods conflict
sun-mercury expression curiosity confidence|restlessness pride criticism
sun-venus charm affection creativity|pleasure dependence pride
sun-mars courage energy leadership|anger conflict impatience
sun-jupiter optimism generosity success|excess pride showmanship
sun-saturn responsibility endurance organisation|frustration doubt delay
sun-uranus originality independence innovation|rebellion surprise restlessness
sun-neptune imagination compassion idealism|confusion escape doubt
sun-pluto transformation leadership intensity|control pressure pride
moon-mercury expression memory intuition|moods restlessness doubt
moon-venus affection charm harmony|dependence moods comfort
moon-mars courage passion protection|anger impatience moods
moon-jupiter generosity faith protection|excess moods comfort
moon-saturn responsibility caution endurance|solitude frustration reserve
moon-uranus intuition originality independence|change restlessness separation
moon-neptune imagination sensitivity compassion|confusion escape dependence
moon-pluto intensity intuition transformation|control passion pressure
mercury-venus tact charm expression|pleasure doubt criticism
mercury-mars wit initiative expression|criticism conflict impatience
mercury-jupiter learning vision optimism|excess confusion restlessness
mercury-saturn method analysis caution|doubt delay criticism
mercury-uranus originality wit innovation|restlessness surprise rebellion
mercury-neptune imagination intuition creativity|confusion escape doubt
mercury-pluto investigation analysis intensity|secrecy control criticism
venus-mars passion charm creativity|conflict impatience pleasure
venus-jupiter generosity pleasure opportunity|excess comfort dependence
venus-saturn endurance responsibility reserve|separation delay solitude
venus-uranus originality encounters independence|surprise separation change
venus-neptune idealism compassion creativity|confusion dependence escape
venus-pluto passion intensity transformation|control secrecy separation
mars-jupiter enthusiasm initiative success|excess impatience conflict
mars-saturn endurance method courage|frustration anger delay
mars-uranus innovation courage independence|rebellion surprise anger
mars-neptune inspiration|confusion escape frustration
mars-pluto energy intensity endurance|pressure anger control
jupiter-saturn organisation success patience|doubt delay frustration
jupiter-uranus opportunity innovation independence|surprise change excess
jupiter-neptune faith idealism compassion|excess confusion escape
jupiter-pluto ambition leadership transformation|control excess pressure
saturn-uranus innovation method endurance|rebellion pressure change
saturn-neptune responsibility compassion organisation|doubt confusion solitude
saturn-pluto endurance organisation investigation|pressure frustration control
uranus-neptune innovation idealism intuition|confusion change escape
uranus-pluto transformation innovation change|rebellion pressure surprise
neptune-pluto intuition transformation investigation|confusion secrecy intensity`.replace('mars-neptune inspiration', 'mars-neptune imagination idealism enthusiasm');
/** What a planet brings to an angle, the North Node or Chiron. */
const ALONE = `sun confidence leadership|pride pressure
moon sensitivity protection|moods dependence
mercury expression curiosity|restlessness criticism
venus charm harmony|dependence pleasure
mars energy courage|conflict anger
jupiter optimism opportunity|excess restlessness
saturn responsibility endurance|frustration delay
uranus originality independence|surprise separation
neptune imagination compassion|confusion doubt
pluto intensity transformation|control pressure`;
const EXTRA: Partial<Record<PointKey, [string, string]>> = { asc: ['presence', 'presence'], mc: ['career', 'reputation'], node: ['encounters', 'encounters'], chiron: ['healing guidance', 'vulnerability'] };
const lines = (t: string) => new Map(t.split('\n').map((l) => { const [head, d] = l.split('|'), [k, ...h] = head.split(' '); return [k, { H: h, D: d.split(' ') }] as const; }));
const PAIRS = lines(PAIR), SINGLE = lines(ALONE);
export const TEN = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'] as const satisfies readonly PointKey[];
/** Points with interpretation texts, in a fixed order that also orders each pair. */
export const POINTS: readonly PointKey[] = [...TEN, 'node', 'chiron', 'asc', 'mc'];
export type Tone = 'N' | 'H' | 'D';
export function pairWords(a: PointKey, b: PointKey, tone: Tone): string[] {
  const [x, y] = POINTS.indexOf(a) <= POINTS.indexOf(b) ? [a, b] : [b, a];
  let w = PAIRS.get(`${x}-${y}`);
  if (!w) {
    const s = SINGLE.get(x), ex = EXTRA[x], ey = EXTRA[y] ?? ['', ''], sp = (t: string) => t.split(' ').filter(Boolean);
    w = s ? { H: [...s.H, ...sp(ey[0])], D: [...s.D, ...sp(ey[1])] } : { H: [...sp(ex?.[0] ?? ''), ...sp(ey[0])], D: [...sp(ex?.[1] ?? ''), ...sp(ey[1])] };
  }
  // A conjunction can go either way: what the pair does well, and its first risk.
  return [...new Set(tone === 'H' ? w.H : tone === 'D' ? w.D : [...w.H.slice(0, 2), w.D[0]])];
}
export const SIGN_NAMES: readonly string[] = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
export const POINT_NAMES: Partial<Record<PointKey, string>> = {
  sun: 'Sun', moon: 'Moon', mercury: 'Mercury', venus: 'Venus', mars: 'Mars', jupiter: 'Jupiter', saturn: 'Saturn', uranus: 'Uranus', neptune: 'Neptune', pluto: 'Pluto',
  node: 'North Node', chiron: 'Chiron', asc: 'Ascendant', mc: 'Midheaven',
};
