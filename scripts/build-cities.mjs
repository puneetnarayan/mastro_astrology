// Writes data/cities.tsv (GeoNames, places over 1,000 people), largest first.
import { mkdirSync, writeFileSync } from 'node:fs';
import cities from 'all-the-cities';

const rows = cities
  .slice()
  .sort((a, b) => b.population - a.population)
  .map((c) => [c.name, c.country, c.adminCode ?? '', c.population, c.loc.coordinates[1], c.loc.coordinates[0]].join('\t'));
const dir = new URL('../data/', import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL('cities.tsv', dir), rows.join('\n'));
console.log(`cities: ${rows.length}`);
