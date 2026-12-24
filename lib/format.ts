import { SIGNS, norm360, type Birth } from './astro/types';

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const p2 = (n: number) => String(n).padStart(2, '0');

/** DD-MMM-YYYY; years before 1 AD are written as BC. */
export const fmtDate = (y: number, m: number, d: number) => `${p2(d)}-${MONTHS[m - 1]}-${y > 0 ? String(y).padStart(4, '0') : `${1 - y} BC`}`;
export const birthDate = (b: Birth) => fmtDate(b.year, b.month, b.day);
export const birthTime = (b: Birth) => (b.timeKnown ? `${p2(b.hour)}:${p2(b.minute)}:${p2(b.second)}` : 'time unknown');
export const fmtUtc = (s: string) => { const m = /^(-?\d+)-(\d+)-(\d+) (.+)$/.exec(s)!; return `${fmtDate(+m[1], +m[2], +m[3])} ${m[4]}`; };

/** Degrees within the sign. Truncated to the arc second, so a planet never appears in the next sign early. */
export function inSign(lon: number) {
  const t = Math.floor(norm360(lon) * 3600 + 1e-6) % 1296000;
  return { sign: Math.floor(t / 108000), name: SIGNS[Math.floor(t / 108000)], deg: Math.floor((t % 108000) / 3600), min: Math.floor((t % 3600) / 60), sec: t % 60 };
}
export function dms(x: number, signed = false) {
  const t = Math.round(Math.abs(x) * 3600);
  return `${x < 0 && t ? '-' : signed ? '+' : ''}${Math.floor(t / 3600)}°${p2(Math.floor((t % 3600) / 60))}′${p2(t % 60)}″`;
}
export function hms(h: number) { const t = Math.round(h * 3600) % 86400; return `${p2(Math.floor(t / 3600))}:${p2(Math.floor((t % 3600) / 60))}:${p2(t % 60)}`; }
export const coord = (v: number, pos: string, neg: string) => {
  const t = Math.round(Math.abs(v) * 60); return `${Math.floor(t / 60)}°${p2(t % 60)}′${v < 0 ? neg : pos}`;
};
export const place = (b: Pick<Birth, 'place' | 'lat' | 'lon'>) => `${b.place ? b.place + ' ' : ''}(${coord(b.lat, 'N', 'S')}, ${coord(b.lon, 'E', 'W')})`;
