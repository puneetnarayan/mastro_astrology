import { z } from 'zod';
import { hashPassword, recordFailure, sha256, startSession, tooManyFailures } from '@/lib/server/auth';
import { pool } from '@/lib/server/db';
import { HttpError, body, clientIp, route } from '@/lib/server/http';

const input = z.object({ code: z.string().min(1).max(200), email: z.email('Enter a valid email').max(200), password: z.string().min(10, 'Use at least 10 characters').max(200) });

/** Creates the one account. Needs a valid one-time code, and works only while no account exists. */
export const POST = route(async (req) => {
  const ip = clientIp(req);
  if (await tooManyFailures(ip)) throw new HttpError(429, 'Too many attempts. Try again in 15 minutes.');
  const b = await body(req, input);
  const hash = await hashPassword(b.password);
  const c = await pool().connect();
  let ok = false;
  try {
    await c.query('BEGIN');
    const code = await c.query('DELETE FROM setup_code WHERE code_hash = $1 AND expires_at > now()', [sha256(b.code)]);
    if (code.rowCount === 1) {
      const made = await c.query('INSERT INTO account (email, password_hash) VALUES ($1, $2) ON CONFLICT DO NOTHING', [b.email.trim().toLowerCase(), hash]);
      ok = made.rowCount === 1;
    }
    await c.query(ok ? 'COMMIT' : 'ROLLBACK');
  } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  if (!ok) { await recordFailure(ip); throw new HttpError(403, 'This setup link is not valid or was already used'); }
  await startSession();
}, { public: true });
