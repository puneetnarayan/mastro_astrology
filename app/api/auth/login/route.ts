import { z } from 'zod';
import { hashPassword, recordFailure, startSession, tooManyFailures, verifyPassword } from '@/lib/server/auth';
import { query } from '@/lib/server/db';
import { HttpError, body, clientIp, route } from '@/lib/server/http';

const input = z.object({ email: z.string().max(200), password: z.string().max(200) });

export const POST = route(async (req) => {
  const ip = clientIp(req);
  if (await tooManyFailures(ip)) throw new HttpError(429, 'Too many attempts. Try again in 15 minutes.');
  const b = await body(req, input);
  const [u] = await query<{ password_hash: string }>('SELECT password_hash FROM account WHERE email = $1', [b.email.trim().toLowerCase()]);
  // Hash even for an unknown email so response time does not reveal which part was wrong.
  const ok = u ? await verifyPassword(b.password, u.password_hash) : (await hashPassword(b.password), false);
  if (!ok) { await recordFailure(ip); throw new HttpError(401, 'Wrong email or password'); }
  await startSession();
}, { public: true });
