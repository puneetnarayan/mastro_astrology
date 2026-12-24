import { GLYPHS } from '@/lib/glyphs';
import { ASPECTS, pointShort, type AspectKey, type PointKey } from '@/lib/astro/types';

/** Points and aspects with no drawn symbol use a short text label. */
const text = (k: string) => (k in ASPECTS ? String(ASPECTS[k as AspectKey].angle) : pointShort(k as PointKey));

export function SvgGlyph({ k, x, y, size, color }: { k: string; x: number; y: number; size: number; color: string }) {
  if (GLYPHS[k]) return <path d={GLYPHS[k]} fill={color} fillRule="nonzero" transform={`translate(${x} ${y}) scale(${size / 1000})`} />;
  return <text x={x} y={y} fill={color} fontSize={size * 0.62} fontWeight={600} textAnchor="middle" dominantBaseline="central">{text(k)}</text>;
}
export function Glyph({ k, size = 16, title }: { k: string; size?: number; title?: string }) {
  return (
    <svg className="glyph" width={size} height={size} viewBox="-500 -500 1000 1000" role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      <SvgGlyph k={k} x={0} y={0} size={1000} color="currentColor" />
    </svg>
  );
}
