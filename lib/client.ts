export async function api<T>(url: string, method = 'GET', data?: unknown, signal?: AbortSignal): Promise<T> {
  let r: Response;
  try {
    r = await fetch(url, { method, signal, headers: data === undefined ? undefined : { 'Content-Type': 'application/json' }, body: data === undefined ? undefined : JSON.stringify(data) });
  } catch (e) { if ((e as Error).name === 'AbortError') throw e; throw new Error('Could not reach the server. Check your connection.'); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && !url.startsWith('/api/auth/')) { location.href = '/login'; }
  if (!r.ok) throw new Error(j.error ?? `Request failed (${r.status})`);
  return j as T;
}
/** Accepts 28.65, -28.65, 28n39, 28 39 10 N, 28°39'N. Returns null when unreadable or out of range. */
export function parseCoord(s: string, axis: 'lat' | 'lon'): number | null {
  const t = s.trim().toUpperCase(), max = axis === 'lat' ? 90 : 180, neg = axis === 'lat' ? 'S' : 'W', pos = axis === 'lat' ? 'N' : 'E';
  let v: number;
  if (/^[+-]?\d+(\.\d+)?$/.test(t)) v = Number(t);
  else {
    const letters = t.replace(/[^A-Z]/g, ''), nums = t.match(/\d+(\.\d+)?/g)?.map(Number) ?? [];
    if ((letters !== neg && letters !== pos) || !nums.length || nums.length > 3 || (nums[1] ?? 0) >= 60 || (nums[2] ?? 0) >= 60) return null;
    v = (nums[0] + (nums[1] ?? 0) / 60 + (nums[2] ?? 0) / 3600) * (letters === neg ? -1 : 1);
  }
  return Math.abs(v) <= max ? v : null;
}
