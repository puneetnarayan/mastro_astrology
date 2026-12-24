import { readFileSync } from 'node:fs';
import path from 'node:path';
import tzLookup from 'tz-lookup';

export type City = { name: string; region: string; country: string; lat: number; lon: number; tz: string };
type Row = { key: string; name: string; cc: string; admin: string; lat: number; lon: number };

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’`.-]/g, ' ').replace(/\s+/g, ' ').trim();
/** Former names people still find on birth certificates. */
const FORMER: Record<string, string> = {
  bombay: 'mumbai', calcutta: 'kolkata', madras: 'chennai', bangalore: 'bengaluru', poona: 'pune', baroda: 'vadodara', benares: 'varanasi', banaras: 'varanasi',
  cawnpore: 'kanpur', simla: 'shimla', trivandrum: 'thiruvananthapuram', cochin: 'kochi', calicut: 'kozhikode', mysore: 'mysuru', gurgaon: 'gurugram', allahabad: 'prayagraj',
  pondicherry: 'puducherry', mangalore: 'mangaluru', saigon: 'ho chi minh city', peking: 'beijing', leningrad: 'saint petersburg', rangoon: 'yangon', constantinople: 'istanbul',
};
const countryNames = new Intl.DisplayNames(['en'], { type: 'region' });
const country = (cc: string) => { try { return countryNames.of(cc) ?? cc; } catch { return cc; } };

let rows: Row[] | null = null;
function load(): Row[] {
  return (rows ??= readFileSync(path.join(process.cwd(), 'data', 'cities.tsv'), 'utf8').split('\n').map((l) => {
    const [name, cc, admin, , lat, lon] = l.split('\t');
    return { key: fold(name), name, cc, admin, lat: Number(lat), lon: Number(lon) };
  }));
}

/** "name" or "name, country / region code". Exact names first, then prefixes; larger places first. */
export function searchCities(q: string, limit = 12): City[] {
  const [head, ...rest] = q.split(',');
  const want = fold(head), where = fold(rest.join(' '));
  if (want.length < 2) return [];
  const alias = FORMER[want];
  const match = (k: string) => k === want || k === alias ? 0 : k.startsWith(want) ? 1 : 2;
  const exact: Row[] = [], prefix: Row[] = [];
  for (const r of load()) {
    const m = match(r.key);
    if (m === 2) continue;
    if (where && r.cc.toLowerCase() !== where && r.admin.toLowerCase() !== where && !fold(country(r.cc)).startsWith(where)) continue;
    (m === 0 ? exact : prefix).push(r);
  }
  return [...exact, ...prefix].slice(0, limit).map((r) => ({
    name: r.name, region: /^[A-Z]{2,3}$/.test(r.admin) ? r.admin : '', country: country(r.cc), lat: r.lat, lon: r.lon, tz: tzLookup(r.lat, r.lon),
  }));
}
