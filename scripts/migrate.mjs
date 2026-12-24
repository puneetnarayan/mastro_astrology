// Applies db/migrations/*.sql in order, each once, in a transaction.
import { readFileSync, readdirSync } from 'node:fs';
import pg from 'pg';

if (process.env.VERCEL && process.env.VERCEL_ENV !== 'production') {
  console.log('migrate: not a production build, skipped');
  process.exit(0);
}
if (!process.env.DATABASE_URL) {
  console.error('migrate: DATABASE_URL is not set');
  process.exit(1);
}
const dir = new URL('../db/migrations/', import.meta.url);
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query('BEGIN');
  await client.query('SELECT pg_advisory_xact_lock(727274)');
  await client.query('CREATE TABLE IF NOT EXISTS schema_migration (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  const done = new Set((await client.query('SELECT name FROM schema_migration')).rows.map((r) => r.name));
  for (const name of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    if (done.has(name)) continue;
    await client.query(readFileSync(new URL(name, dir), 'utf8'));
    await client.query('INSERT INTO schema_migration (name) VALUES ($1)', [name]);
    console.log('migrate: applied', name);
  }
  await client.query('COMMIT');
} catch (e) {
  await client.query('ROLLBACK').catch(() => {});
  throw e;
} finally {
  await client.end();
}
