import { z } from 'zod';
import { BirthDataError } from '../astro/time';
import { signedIn } from './auth';

export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }

type Ctx = { params: Promise<Record<string, string>> };
type Handler = (req: Request, params: Record<string, string>) => Promise<unknown>;

/** Wraps a route: same-origin check on writes, session check, JSON output, safe errors. */
export function route(fn: Handler, opts: { public?: boolean } = {}) {
  return async (req: Request, ctx: Ctx): Promise<Response> => {
    try {
      if (req.method !== 'GET') {
        const origin = req.headers.get('origin');
        if (origin && new URL(origin).host !== req.headers.get('host')) throw new HttpError(403, 'Cross-site request refused');
      }
      if (!opts.public && !(await signedIn())) throw new HttpError(401, 'Please sign in again');
      return Response.json((await fn(req, await ctx.params)) ?? { ok: true }, { headers: { 'Cache-Control': 'private, no-store' } });
    } catch (e) {
      if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
      if (e instanceof BirthDataError) return Response.json({ error: e.message }, { status: 422 });
      if (e instanceof z.ZodError) {
        const i = e.issues[0];
        return Response.json({ error: `${i.path.join(' ') || 'Input'}: ${i.message}` }, { status: 400 });
      }
      console.error(e);
      return Response.json({ error: 'Something went wrong on the server' }, { status: 500 });
    }
  };
}

export async function body<T>(req: Request, schema: z.ZodType<T>): Promise<T> {
  let json: unknown;
  try { json = await req.json(); } catch { throw new HttpError(400, 'Expected JSON'); }
  return schema.parse(json);
}
export const uuid = (s: string) => { if (!z.uuid().safeParse(s).success) throw new HttpError(404, 'Not found'); return s; };
export const clientIp = (req: Request) => req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown';
export const isUnique = (e: unknown) => (e as { code?: string })?.code === '23505';
