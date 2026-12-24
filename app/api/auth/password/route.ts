import { z } from 'zod';
import { hashPassword, recordFailure, startSession, tooManyFailures, verifyPassword } from '@/lib/server/auth';
import { query } from '@/lib/server/db';
import { HttpError, body, clientIp, route } from '@/lib/server/http';

const input = z.object({ current: z.string().max(200), next: z.string().min(10, 'Use at least 10 characters').max(200) });

/** Changes the password and signs out every other device. */
export const POST = route(async (req) => {
  const ip = clientIp(req);
  if (await tooManyFailures(ip)) throw new HttpError(429, 'Too many attempts. Try again in 15 minutes.');
  const b = await body(req, input);
  const [u] = await query<{ password_hash: string }>('SELECT password_hash FROM account');
  if (!(await verifyPassword(b.current, u.password_hash))) { await recordFailure(ip); throw new HttpError(403, 'The current password is wrong'); }
  await query('UPDATE account SET password_hash = $1', [await hashPassword(b.next)]);
  await query('DELETE FROM session');
  await startSession();
});
