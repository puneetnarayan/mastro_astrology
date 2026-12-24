import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { query } from './db';

const COOKIE = 'mastro_session';
const DAYS = 30;
const N = 16384, R = 8, P = 5;

export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

const derive = (pw: string, salt: Buffer) => new Promise<Buffer>((ok, bad) =>
  scrypt(pw.normalize('NFKC'), salt, 32, { N, r: R, p: P, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? bad(e) : ok(k))));

export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString('base64')}$${(await derive(pw, salt)).toString('base64')}`;
}
export async function verifyPassword(pw: string, stored: string) {
  const [, salt, key] = stored.split('$');
  return timingSafeEqual(await derive(pw, Buffer.from(salt, 'base64')), Buffer.from(key, 'base64'));
}

export async function startSession() {
  const token = randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + DAYS * 86400_000);
  await query('DELETE FROM session WHERE expires_at < now()');
  await query('INSERT INTO session (token_hash, expires_at) VALUES ($1, $2)', [sha256(token), expires]);
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', expires });
}
export async function endSession() {
  const jar = await cookies(), token = jar.get(COOKIE)?.value;
  if (token) await query('DELETE FROM session WHERE token_hash = $1', [sha256(token)]);
  jar.delete(COOKIE);
}
export async function signedIn(): Promise<boolean> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return false;
  return (await query('SELECT 1 FROM session WHERE token_hash = $1 AND expires_at > now()', [sha256(token)])).length === 1;
}

/** Throttle: 10 failed attempts per address in 15 minutes. */
export async function tooManyFailures(ip: string) {
  const [r] = await query<{ n: number }>("SELECT count(*)::int AS n FROM login_failure WHERE ip = $1 AND at > now() - interval '15 minutes'", [ip]);
  return r.n >= 10;
}
export async function recordFailure(ip: string) {
  await query("DELETE FROM login_failure WHERE at < now() - interval '1 day'");
  await query('INSERT INTO login_failure (ip) VALUES ($1)', [ip]);
}
