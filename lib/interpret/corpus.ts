/** Original interpretation texts and keywords in English and French. Nothing here comes from Mastro. */
import type { PointKey } from '../astro/types';
export const LANGS = { en: 'English', fr: 'Français' } as const;
export type Lang = keyof typeof LANGS;
type Two = readonly [en: string, fr: string];

/** Keywords by family. Words of one family are close in meaning: the synthesis tree puts them under the strongest one. */
const FAMILIES: Record<string, string> = {
  action: 'energy/énergie, initiative/initiative, courage/courage, enthusiasm/enthousiasme, impatience/impatience',
  self: 'confidence/confiance en soi, pride/fierté, generosity/générosité, leadership/sens du commandement, showmanship/goût de briller, presence/présence',
  stability: 'patience/patience, endurance/endurance, practicality/sens pratique, comfort/goût du confort, stubbornness/obstination, resources/ressources, property/patrimoine',
  discipline: 'responsibility/responsabilité, method/méthode, caution/prudence, reserve/réserve, delay/retard, service/service, routine/routine',
  mind: 'curiosity/curiosité, analysis/analyse, expression/expression, learning/apprentissage, wit/vivacité d’esprit, criticism/esprit critique, restlessness/agitation',
  feeling: 'sensitivity/sensibilité, memory/mémoire du passé, moods/humeurs changeantes, protection/protection, intuition/intuition, home/foyer, family/famille',
  bond: 'affection/affection, harmony/harmonie, charm/charme, cooperation/coopération, tact/tact, dependence/dépendance, pleasure/plaisir',
  freedom: 'independence/indépendance, originality/originalité, change/changement, surprise/imprévu, rebellion/révolte, innovation/innovation',
  dream: 'imagination/imagination, creativity/créativité, compassion/compassion, idealism/idéalisme, confusion/confusion, escape/fuite, solitude/solitude',
  depth: 'intensity/intensité, transformation/transformation, passion/passion, control/besoin de contrôle, secrecy/goût du secret, investigation/esprit d’enquête',
  growth: 'optimism/optimisme, opportunity/occasion, vision/vision, travel/voyage, faith/foi, excess/excès',
  ambition: 'ambition/ambition, success/réussite, reputation/réputation, career/carrière, organisation/organisation',
  tension: 'conflict/conflit, frustration/frustration, anger/colère, pressure/pression, separation/séparation, doubt/doute',
  social: 'friendship/amitié, community/vie collective, encounters/rencontres',
  repair: 'vulnerability/vulnérabilité, healing/réparation, guidance/transmission',
};
export const WORDS: Record<string, { en: string; fr: string; family: string }> = Object.fromEntries(Object.entries(FAMILIES).flatMap(([family, l]) => l.split(', ').map((w) => { const [en, fr] = w.split('/'); return [en, { en, fr, family }]; })));

export const DOMAIN: Partial<Record<PointKey, Two>> = {
  sun: ['identity and will', 'l’identité et la volonté'], moon: ['feelings and habits', 'les émotions et les habitudes'], mercury: ['thinking and speech', 'la pensée et la parole'],
  venus: ['love and taste', 'l’amour et le goût'], mars: ['drive and desire', 'l’élan et le désir'], jupiter: ['growth and trust', 'l’expansion et la confiance'],
  saturn: ['limits and duty', 'les limites et le devoir'], uranus: ['the need for freedom', 'le besoin de liberté'], neptune: ['dreams and ideals', 'les rêves et les idéaux'],
  pluto: ['power and deep change', 'le pouvoir et les mutations profondes'], node: ['the path of growth', 'la voie d’évolution'], chiron: ['old wounds and what they teach', 'les blessures anciennes et leur leçon'],
  asc: ['the way of meeting the world', 'la manière d’aborder le monde'], mc: ['aims and public role', 'les buts et le rôle public'],
};
/** What a transit of this planet does. */
export const MOVER: Partial<Record<PointKey, Two>> = {
  sun: ['A few days of attention', 'Quelques jours d’attention'], moon: ['A few hours of feeling', 'Quelques heures d’émotion'], mercury: ['A short spell of news and talk', 'Un court moment de nouvelles et d’échanges'],
  venus: ['A short spell of ease and contact', 'Un court moment de détente et de contacts'], mars: ['A burst of drive', 'Une poussée d’énergie'], jupiter: ['A phase of growth', 'Une phase d’expansion'],
  saturn: ['A phase of testing and building', 'Une phase d’épreuve et de construction'], uranus: ['A long phase of change', 'Une longue phase de changement'], neptune: ['A long phase of dissolving and dreaming', 'Une longue phase de flou et de rêve'],
  pluto: ['A long phase of deep renewal', 'Une longue phase de renouveau profond'], node: ['A phase of meetings', 'Une phase de rencontres'], chiron: ['A phase of repair', 'Une phase de réparation'],
};
/** Signs, Aries to Pisces: how a planet acts there, then its keywords. */
export const SIGN_TEXT: readonly (readonly [string, string, string])[] = [
  ['a direct start, a taste for being first, little patience with delay', 'un départ direct, le goût d’être premier, peu de patience face aux délais', 'initiative courage energy impatience'],
  ['a steady pace, loyalty to what is proven, pleasure in simple things', 'un rythme régulier, la fidélité à ce qui a fait ses preuves, le plaisir des choses simples', 'patience comfort practicality stubbornness'],
  ['quick links between ideas, a need for variety, ease with words', 'des liens rapides entre les idées, un besoin de variété, l’aisance avec les mots', 'curiosity expression wit restlessness'],
  ['care for what is close, a long memory, a shell when hurt', 'le soin des proches, une longue mémoire, une carapace en cas de blessure', 'sensitivity protection family moods'],
  ['warmth, a wish to be seen, loyalty from the heart', 'la chaleur, le désir d’être vu, une loyauté qui vient du cœur', 'confidence generosity pride showmanship'],
  ['attention to detail, a wish to be useful, a sharp eye for faults', 'l’attention au détail, le désir d’être utile, un œil vif pour les défauts', 'analysis method service criticism'],
  ['a search for balance, thought for the other side, reluctance to choose', 'la recherche d’équilibre, le souci de l’autre, la difficulté à choisir', 'harmony cooperation tact dependence'],
  ['strong feeling kept inside, all or nothing, a search for what is hidden', 'des sentiments forts et retenus, le tout ou rien, la quête de ce qui est caché', 'intensity passion secrecy investigation'],
  ['a wide view, frank speech, a need for space and meaning', 'une vue large, la franchise, un besoin d’espace et de sens', 'optimism vision travel enthusiasm'],
  ['a long view, self-control, respect for what is earned', 'une vue à long terme, la maîtrise de soi, le respect de ce qui se mérite', 'ambition responsibility endurance reserve'],
  ['distance and clear principles, friendship before habit, ideas ahead of their time', 'du recul et des principes clairs, l’amitié avant l’habitude, des idées en avance', 'originality independence community innovation'],
  ['open borders, sympathy, a tendency to drift', 'des frontières ouvertes, la sympathie, une tendance à dériver', 'compassion imagination intuition confusion'],
];
export const HOUSE_TEXT: readonly (readonly [string, string, string])[] = [
  ['the body, first impressions and personal choices', 'le corps, la première impression et les choix personnels', 'presence confidence initiative'],
  ['money, possessions and self-worth', 'l’argent, les biens et l’estime de soi', 'resources practicality property'],
  ['talk, study, brothers, sisters and short trips', 'les échanges, l’étude, la fratrie et les petits trajets', 'expression curiosity learning'],
  ['home, parents and private roots', 'le foyer, les parents et les racines', 'home family memory'],
  ['play, romance, children and creative work', 'le jeu, les amours, les enfants et la création', 'creativity pleasure showmanship'],
  ['daily work, health habits and service', 'le travail quotidien, l’hygiène de vie et le service', 'routine method service'],
  ['partners, contracts and open rivals', 'les partenaires, les contrats et les rivaux déclarés', 'cooperation encounters harmony'],
  ['shared resources, crises and deep bonds', 'les ressources partagées, les crises et les liens profonds', 'transformation intensity secrecy'],
  ['long journeys, higher study and beliefs', 'les longs voyages, les études supérieures et les convictions', 'travel vision learning'],
  ['career, standing and public duty', 'la carrière, la position et le devoir public', 'career reputation ambition'],
  ['friends, groups and plans', 'les amis, les groupes et les projets', 'friendship community vision'],
  ['solitude, hidden work and the inner life', 'la solitude, le travail caché et la vie intérieure', 'solitude compassion intuition'],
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
export const SIGN_NAMES: readonly Two[] = [['Aries', 'Bélier'], ['Taurus', 'Taureau'], ['Gemini', 'Gémeaux'], ['Cancer', 'Cancer'], ['Leo', 'Lion'], ['Virgo', 'Vierge'], ['Libra', 'Balance'], ['Scorpio', 'Scorpion'], ['Sagittarius', 'Sagittaire'], ['Capricorn', 'Capricorne'], ['Aquarius', 'Verseau'], ['Pisces', 'Poissons']];
export const POINT_NAMES: Partial<Record<PointKey, Two>> = {
  sun: ['Sun', 'Soleil'], moon: ['Moon', 'Lune'], mercury: ['Mercury', 'Mercure'], venus: ['Venus', 'Vénus'], mars: ['Mars', 'Mars'], jupiter: ['Jupiter', 'Jupiter'], saturn: ['Saturn', 'Saturne'], uranus: ['Uranus', 'Uranus'], neptune: ['Neptune', 'Neptune'], pluto: ['Pluto', 'Pluton'],
  node: ['North Node', 'Nœud Nord'], chiron: ['Chiron', 'Chiron'], asc: ['Ascendant', 'Ascendant'], mc: ['Midheaven', 'Milieu du Ciel'],
};
