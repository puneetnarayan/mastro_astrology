'use client';
import type { Ref } from 'react';
import { inSign } from '@/lib/format';
import { ASPECTS, SIGNS, norm360, pointLabel, signName, type ChartResult, type PointKey, type Settings } from '@/lib/astro/types';
import { SvgGlyph } from './Glyph';

export const LIGHT = {
  bg: '#ffffff', line: '#8b8984', faint: '#d8d6cf', text: '#0b0b0b', muted: '#6b6963', accent: '#2a5fa8',
  elements: ['#fbdcd6', '#dcefdc', '#fdf0cc', '#d9e9f7'], signs: ['#b23a2a', '#2f6f3a', '#8a6100', '#235f9c'], H: '#2a78d6', D: '#d03b3b', N: '#199e70',
};
export const DARK: typeof LIGHT = {
  bg: '#222221', line: '#85837d', faint: '#3d3c39', text: '#f0efec', muted: '#a9a79f', accent: '#8fbdf0',
  elements: ['#4a2a26', '#263f2b', '#463a1c', '#233a50'], signs: ['#f19a8b', '#93cf9d', '#e8c46a', '#8fc1ee'], H: '#5b9cec', D: '#ec7171', N: '#3cc491',
};

const C = 360, R = { outer: 340, sign: 300, planet: 268, deg: 240, sec: 221, houseOut: 206, houseIn: 184 };

/** Pushes labels apart around the circle while keeping their order. */
export function spread(lons: number[], min: number): number[] {
  const n = lons.length;
  if (n < 2) return lons.slice();
  const gap0 = Math.min(min, 360 / n);
  const order = lons.map((_, i) => i).sort((a, b) => lons[a] - lons[b]);
  const pos = order.map((i) => lons[i]);
  for (let it = 0; it < 400; it++) {
    let moved = false;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, gap = pos[j] + (j === 0 ? 360 : 0) - pos[i];
      if (gap < gap0 - 0.01) { const d = (gap0 - gap) / 2; pos[i] -= d; pos[j] += d; moved = true; }
    }
    if (!moved) break;
  }
  const out: number[] = [];
  order.forEach((i, k) => { out[i] = norm360(pos[k]); });
  return out;
}

type Props = {
  chart: ChartResult; settings: Settings; dark: boolean; focus?: PointKey | null; onFocus?: (k: PointKey | null) => void; onHover?: (k: PointKey | null) => void;
  caption?: string[]; svgRef?: Ref<SVGSVGElement>;
};

export function Wheel({ chart, settings, dark, focus = null, onFocus, onHover, caption, svgRef }: Props) {
  const pal = dark ? DARK : LIGHT;
  const base = settings.ascLeft && chart.asc !== null ? chart.asc : 0;
  // Rounded so server and browser render identical numbers.
  const at = (lon: number, r: number) => {
    const t = ((180 + lon - base) * Math.PI) / 180;
    return [+(C + r * Math.cos(t)).toFixed(2), +(C - r * Math.sin(t)).toFixed(2)] as const;
  };
  const seg = (lon: number, a: number, b: number) => { const [x1, y1] = at(lon, a), [x2, y2] = at(lon, b); return { x1, y1, x2, y2 }; };
  const angles = chart.points.filter((p) => p.key === 'asc' || p.key === 'mc');
  const bodies = chart.points.filter((p) => p.key !== 'asc' && p.key !== 'mc');
  const shown = spread(bodies.map((p) => p.lon), 7.2);
  const lon = Object.fromEntries(chart.points.map((p) => [p.key, p.lon])) as Record<PointKey, number>;
  const lines = chart.aspects.filter((a) => a.type !== 'conjunction' && (focus ? a.a === focus || a.b === focus : settings.showAspects));
  const top = caption ? caption.length * 20 + 16 : 0;

  return (
    <svg ref={svgRef} xmlns="http://www.w3.org/2000/svg" viewBox={`-14 ${-top} 748 ${720 + top}`} className="wheel" role="img" aria-label="Chart wheel"
      fontFamily="'DM Sans Variable', system-ui, 'Segoe UI', sans-serif" onClick={() => onFocus?.(null)}>
      <rect x={-14} y={-top} width={748} height={720 + top} fill={pal.bg} />
      {caption?.map((t, i) => <text key={i} x={24} y={-top + 24 + i * 20} fill={i ? pal.muted : pal.text} fontSize={i ? 13 : 17} fontWeight={i ? 400 : 700}>{t}</text>)}

      {SIGNS.map((s, i) => {
        const a = i * 30, [x1, y1] = at(a, R.outer), [x2, y2] = at(a + 30, R.outer), [x3, y3] = at(a + 30, R.sign), [x4, y4] = at(a, R.sign), [gx, gy] = at(a + 15, (R.outer + R.sign) / 2);
        return (
          <g key={s}>
            <title>{signName(i)}</title>
            <path d={`M${x1} ${y1}A${R.outer} ${R.outer} 0 0 0 ${x2} ${y2}L${x3} ${y3}A${R.sign} ${R.sign} 0 0 1 ${x4} ${y4}Z`} fill={pal.elements[i % 4]} stroke={pal.line} strokeWidth={0.8} />
            <SvgGlyph k={s} x={gx} y={gy} size={27} color={pal.signs[i % 4]} />
          </g>
        );
      })}
      {Array.from({ length: 360 }, (_, d) => <line key={d} {...seg(d, R.sign, R.sign - (d % 10 === 0 ? 9 : d % 5 === 0 ? 7 : 4))} stroke={pal.line} strokeWidth={0.6} />)}
      <circle cx={C} cy={C} r={R.sign} fill="none" stroke={pal.line} strokeWidth={0.8} />
      <circle cx={C} cy={C} r={R.houseOut} fill="none" stroke={pal.line} strokeWidth={0.8} />
      <circle cx={C} cy={C} r={R.houseIn} fill="none" stroke={pal.line} strokeWidth={0.8} />

      {chart.cusps?.map((c, i) => {
        const mid = c + norm360(chart.cusps![(i + 1) % 12] - c) / 2, [nx, ny] = at(mid, (R.houseOut + R.houseIn) / 2);
        return (
          <g key={i}>
            <line {...seg(c, R.sign, settings.fullHouseLines ? 0 : R.houseIn)} stroke={pal.line} strokeWidth={0.8} strokeDasharray={settings.fullHouseLines ? undefined : '3 3'} />
            <text x={nx} y={ny} fontSize={12} fill={pal.muted} textAnchor="middle" dominantBaseline="central">{i + 1}</text>
          </g>
        );
      })}

      {lines.map((a) => {
        const [x1, y1] = at(lon[a.a], R.houseIn), [x2, y2] = at(lon[a.b], R.houseIn), col = pal[ASPECTS[a.type].nature], minor = ASPECTS[a.type].angle % 60 !== 0 && ASPECTS[a.type].angle !== 90;
        return (
          <g key={`${a.a}-${a.b}`}>
            <title>{`${pointLabel(a.a)} ${ASPECTS[a.type].label.toLowerCase()} ${pointLabel(a.b)}, orb ${a.orb.toFixed(2)}°`}</title>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={col} strokeWidth={a.orb < 1 ? 2 : 1.1} strokeDasharray={minor ? '5 4' : undefined} />
            <SvgGlyph k={a.type} x={+((x1 + x2) / 2).toFixed(2)} y={+((y1 + y2) / 2).toFixed(2)} size={13} color={col} />
          </g>
        );
      })}

      {angles.map((p) => [0, 180].map((o) => {
        const label = p.key === 'asc' ? (o ? 'Dsc' : 'Asc') : o ? 'IC' : 'MC', [tx, ty] = at(p.lon + o, R.outer + 11), s = inSign(p.lon + o);
        return (
          <g key={p.key + o}>
            <title>{`${label} ${s.deg}°${s.min}′ ${signName(s.sign)}`}</title>
            <line {...seg(p.lon + o, R.sign, R.houseIn)} stroke={pal.accent} strokeWidth={2.2} />
            <text x={tx} y={ty} fontSize={12} fontWeight={700} fill={pal.accent} textAnchor="middle" dominantBaseline="central">{label}</text>
          </g>
        );
      }))}

      {bodies.map((p, i) => {
        const [gx, gy] = at(shown[i], R.planet), [dx, dy] = at(shown[i], R.deg), [mx, my] = at(shown[i], R.sec), s = inSign(p.lon), [x1, y1] = at(p.lon, R.sign - 9), [x2, y2] = at(shown[i], R.planet + 14);
        const dim = focus !== null && focus !== p.key && !lines.some((a) => a.a === p.key || a.b === p.key) && !chart.aspects.some((a) => (a.a === focus && a.b === p.key) || (a.b === focus && a.a === p.key));
        const retro = p.speed < 0 && p.key !== 'node' && p.key !== 'southNode';
        return (
          <g key={p.key} opacity={dim ? 0.35 : 1} style={{ cursor: onFocus ? 'pointer' : undefined }} data-point={p.key}
            onMouseEnter={() => onHover?.(p.key)} onMouseLeave={() => onHover?.(null)} onClick={(e) => { e.stopPropagation(); onFocus?.(p.key); }}>
            <title>{`${pointLabel(p.key)} ${s.deg}°${String(s.min).padStart(2, '0')}′ ${signName(s.sign)}${retro ? ', retrograde' : ''}${p.house ? `, house ${p.house}` : ''}`}</title>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={pal.line} strokeWidth={0.8} />
            <circle cx={gx} cy={gy} r={15} fill={pal.bg} fillOpacity={0.01} />
            <SvgGlyph k={p.key} x={gx} y={gy} size={24} color={focus === p.key ? pal.accent : pal.text} />
            <text x={dx} y={dy} fontSize={12} fontWeight={600} fill={pal.text} textAnchor="middle" dominantBaseline="central">{s.deg}°</text>
            <text x={mx} y={my} fontSize={9.5} fill={pal.muted} textAnchor="middle" dominantBaseline="central">{String(s.min).padStart(2, '0')}′{retro ? 'R' : ''}</text>
          </g>
        );
      })}
    </svg>
  );
}
