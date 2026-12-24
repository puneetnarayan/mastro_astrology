'use client';
import { useRef, useState, type PointerEvent, type Ref } from 'react';
import { inSign } from '@/lib/format';
import { ASPECTS, SIGNS, arc, isDated, norm360, pointLabel, signName, type Aspect, type ChartResult, type PointKey, type RingResult, type Settings } from '@/lib/astro/types';
import { SvgGlyph } from './Glyph';

export const LIGHT = {
  bg: '#ffffff', line: '#8b8984', faint: '#d8d6cf', text: '#0b0b0b', muted: '#6b6963', accent: '#2a5fa8',
  elements: ['#fbdcd6', '#dcefdc', '#fdf0cc', '#d9e9f7'], signs: ['#b23a2a', '#2f6f3a', '#8a6100', '#235f9c'], H: '#2a78d6', D: '#d03b3b', N: '#199e70', ring: ['#1c6b8c', '#7a4a9c'],
};
export const DARK: typeof LIGHT = {
  bg: '#222221', line: '#85837d', faint: '#3d3c39', text: '#f0efec', muted: '#a9a79f', accent: '#8fbdf0',
  elements: ['#4a2a26', '#263f2b', '#463a1c', '#233a50'], signs: ['#f19a8b', '#93cf9d', '#e8c46a', '#8fc1ee'], H: '#5b9cec', D: '#ec7171', N: '#3cc491', ring: ['#7fc8e6', '#cba4e8'],
};

const C = 360;
/** Radii for the natal chart alone, with one extra wheel, and with two. `rings` runs from the middle wheel outwards. */
const LAYOUT = [
  { outer: 340, sign: 300, planet: 268, deg: 240, sec: 221, houseOut: 206, houseIn: 184, size: 24, rings: [] },
  { outer: 340, sign: 308, planet: 226, deg: 202, sec: 186, houseOut: 174, houseIn: 157, size: 22, rings: [{ planet: 287, deg: 264, inner: 250 }] },
  { outer: 340, sign: 313, planet: 202, deg: 181, sec: 0, houseOut: 169, houseIn: 153, size: 20, rings: [{ planet: 252, deg: 231, inner: 220 }, { planet: 298, deg: 277, inner: 266 }] },
];
/** A point on the wheel: natal points use their key, points of extra wheels are prefixed "0:" (middle) or "1:" (outer). */
export type Id = string;
export const ringId = (i: number, k: PointKey): Id => `${i}:${k}`;
export type Network = 'cross' | 'own' | 'natal';
export type Line = Omit<Aspect, 'a' | 'b'> & { a: Id; b: Id };
type Drag = { ring: number; key: PointKey; lon: number; snap: string | null; back: boolean };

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
  chart: ChartResult; settings: Settings; dark: boolean; focus?: Id | null; onFocus?: (k: Id | null) => void; onHover?: (k: Id | null) => void;
  rings?: RingResult[]; network?: Network; onDrag?: (ring: number, key: PointKey, lon: number, back: boolean) => void;
  /** Replaces the aspect lines chosen by `network`. */
  draw?: Line[];
  /** Points to highlight, for resonances and repetitions. */
  marks?: Partial<Record<Id, 'resonance' | 'repetition'>>;
  caption?: string[]; svgRef?: Ref<SVGSVGElement>;
};

export function Wheel({ chart, settings, dark, focus = null, onFocus, onHover, rings = [], network = 'cross', onDrag, draw, marks, caption, svgRef }: Props) {
  const R = LAYOUT[rings.length], natalOut = R.rings[0]?.inner ?? R.sign;
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragged = useRef(false);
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
  const shown = spread(bodies.map((p) => p.lon), (80 * R.size) / R.planet);
  const lon = Object.fromEntries([...chart.points.map((p) => [p.key, p.lon]), ...rings.flatMap((r, i) => r.points.map((p) => [ringId(i, p.key), p.lon]))]) as Record<Id, number>;
  const all: Line[] = draw ?? (!rings.length || network === 'natal' ? chart.aspects
    : rings.flatMap((r, i) => (network === 'own' ? r.own.map((a) => ({ ...a, a: ringId(i, a.a), b: ringId(i, a.b) })) : r.toNatal.map((a) => ({ ...a, a: ringId(i, a.a) })))));
  const near = focus ? all.filter((a) => a.a === focus || a.b === focus) : [];
  // Between two wheels a conjunction can be drawn; within one wheel it is visible anyway.
  const lines = (focus ? near : settings.showAspects ? all : []).filter((a) => a.type !== 'conjunction');
  const lit = (id: Id) => !focus || focus === id || near.some((a) => a.a === id || a.b === id);
  const disc = (id: Id) => { const m = marks?.[id]; return m ? { fill: m === 'repetition' ? pal.D : pal.H, fillOpacity: 0.35 } : { fill: pal.bg, fillOpacity: 0.01 }; };
  const name = (id: Id) => { const [r, k] = id.includes(':') ? id.split(':') : ['', id]; return `${pointLabel(k as PointKey)}${r ? ` (${rings[+r]?.method})` : ''}`; };

  const startDrag = (ring: number, key: PointKey, e: PointerEvent<SVGGElement>) => {
    if (!onDrag || e.button !== 0) return;
    const svg = e.currentTarget.ownerSVGElement!, x0 = e.clientX, y0 = e.clientY;
    let cur: Drag | null = null;
    dragged.current = false;
    const read = (ev: globalThis.PointerEvent): Drag => {
      const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
      const at = norm360((Math.atan2(C - p.y, p.x - C) * 180) / Math.PI - 180 + base);
      const spots = [...chart.points.map((q) => ({ lon: q.lon, t: `natal ${pointLabel(q.key)}` })), ...(chart.cusps ?? []).map((c, i) => ({ lon: c, t: `house ${i + 1}` })), ...SIGNS.map((_, i) => ({ lon: i * 30, t: `0° ${signName(i)}` }))];
      const best = spots.map((q) => ({ ...q, d: Math.abs(arc(q.lon, at)) })).sort((a, b) => a.d - b.d)[0];
      return { ring, key, lon: best.d < 1.6 ? best.lon : at, snap: best.d < 1.6 ? best.t : null, back: ev.ctrlKey || ev.shiftKey || ev.metaKey };
    };
    const move = (ev: globalThis.PointerEvent) => { if (!cur && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return; dragged.current = true; cur = read(ev); setDrag(cur); };
    const stop = (ev: Event) => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', stop); removeEventListener('pointercancel', stop); setDrag(null);
      if (cur && ev.type === 'pointerup') onDrag(ring, key, cur.lon, cur.back);
    };
    addEventListener('pointermove', move); addEventListener('pointerup', stop); addEventListener('pointercancel', stop);
  };
  const top = caption ? caption.length * 20 + 16 : 0;

  return (
    <svg ref={svgRef} xmlns="http://www.w3.org/2000/svg" viewBox={`-14 ${-top} 748 ${720 + top}`} className="wheel" role="img" aria-label="Chart wheel"
      fontFamily="'DM Sans Variable', system-ui, 'Segoe UI', sans-serif" onClick={() => { if (dragged.current) dragged.current = false; else onFocus?.(null); }}>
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
      {R.rings.map((r) => <circle key={r.inner} cx={C} cy={C} r={r.inner} fill="none" stroke={pal.line} strokeWidth={0.8} />)}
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
            <title>{`${name(a.a)} ${ASPECTS[a.type].label.toLowerCase()} ${name(a.b)}, orb ${a.orb.toFixed(2)}°`}</title>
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
        const [gx, gy] = at(shown[i], R.planet), [dx, dy] = at(shown[i], R.deg), [mx, my] = at(shown[i], R.sec), s = inSign(p.lon), [x1, y1] = at(p.lon, natalOut - (rings.length ? 0 : 9)), [x2, y2] = at(shown[i], R.planet + 14);
        const retro = p.speed < 0 && p.key !== 'node' && p.key !== 'southNode';
        return (
          <g key={p.key} opacity={lit(p.key) ? 1 : 0.35} style={{ cursor: onFocus ? 'pointer' : undefined }} data-point={p.key}
            onMouseEnter={() => onHover?.(p.key)} onMouseLeave={() => onHover?.(null)} onClick={(e) => { e.stopPropagation(); onFocus?.(p.key); }}>
            <title>{`${pointLabel(p.key)} ${s.deg}°${String(s.min).padStart(2, '0')}′ ${signName(s.sign)}${retro ? ', retrograde' : ''}${p.house ? `, house ${p.house}` : ''}`}</title>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={pal.line} strokeWidth={0.8} />
            <circle cx={gx} cy={gy} r={15} {...disc(p.key)} />
            <SvgGlyph k={p.key} x={gx} y={gy} size={R.size} color={focus === p.key ? pal.accent : pal.text} />
            <text x={dx} y={dy} fontSize={12} fontWeight={600} fill={pal.text} textAnchor="middle" dominantBaseline="central">{s.deg}°</text>
            {R.sec > 0 ? <text x={mx} y={my} fontSize={9.5} fill={pal.muted} textAnchor="middle" dominantBaseline="central">{String(s.min).padStart(2, '0')}′{retro ? 'R' : ''}</text>
              : retro && <text x={gx + 11} y={gy + 8} fontSize={8.5} fill={pal.muted} textAnchor="middle" dominantBaseline="central">R</text>}
          </g>
        );
      })}

      {rings.map((r, i) => {
        const L = R.rings[i], place = spread(r.points.map((p) => p.lon), (80 * 21) / L.planet), out = i + 1 < rings.length ? R.rings[i + 1].inner : R.sign;
        const movable = onDrag && isDated(r.method);
        return r.points.map((p, j) => {
          const id = ringId(i, p.key), [gx, gy] = at(place[j], L.planet), [dx, dy] = at(place[j], L.deg), s = inSign(p.lon), retro = p.speed < 0 && p.key !== 'node' && p.key !== 'southNode';
          const col = focus === id ? pal.accent : pal.ring[i];
          return (
            <g key={id} opacity={lit(id) ? 1 : 0.35} style={{ cursor: movable ? 'grab' : onFocus ? 'pointer' : undefined, touchAction: movable ? 'none' : undefined }} data-point={id}
              onPointerDown={movable ? (e) => startDrag(i, p.key, e) : undefined}
              onMouseEnter={() => onHover?.(id)} onMouseLeave={() => onHover?.(null)} onClick={(e) => { e.stopPropagation(); if (dragged.current) dragged.current = false; else onFocus?.(id); }}>
              <title>{`${name(id)} ${s.deg}°${String(s.min).padStart(2, '0')}′ ${signName(s.sign)}${retro ? ', retrograde' : ''}${p.natalHouse ? `, natal house ${p.natalHouse}` : ''}`}</title>
              <line {...seg(p.lon, out, out - 6)} stroke={col} strokeWidth={1.4} /><line {...seg(p.lon, L.inner, L.inner + 5)} stroke={col} strokeWidth={1.4} />
              <circle cx={gx} cy={gy} r={13} {...disc(id)} />
              <SvgGlyph k={p.key} x={gx} y={gy} size={21} color={col} />
              <text x={dx} y={dy} fontSize={10.5} fontWeight={600} fill={col} textAnchor="middle" dominantBaseline="central">{s.deg}°{retro ? 'R' : ''}</text>
            </g>
          );
        });
      })}
      {drag && (() => {
        const s = inSign(drag.lon), [gx, gy] = at(drag.lon, R.rings[drag.ring].planet);
        return (
          <g pointerEvents="none">
            <line {...seg(drag.lon, 0, R.sign)} stroke={pal.N} strokeWidth={drag.snap ? 2.5 : 1.2} />
            <circle cx={gx} cy={gy} r={15} fill={pal.bg} stroke={pal.N} /><SvgGlyph k={drag.key} x={gx} y={gy} size={21} color={pal.N} />
            <rect x={C - 105} y={C - 24} width={210} height={48} rx={6} fill={pal.bg} stroke={pal.line} />
            <text x={C} y={C - 8} fontSize={13} fontWeight={700} fill={pal.text} textAnchor="middle" dominantBaseline="central">{`${s.deg}°${String(s.min).padStart(2, '0')}′ ${signName(s.sign)}${drag.snap ? ` · ${drag.snap}` : ''}`}</text>
            <text x={C} y={C + 11} fontSize={11} fill={pal.muted} textAnchor="middle" dominantBaseline="central">{drag.back ? 'Release: previous date' : 'Release: next date (Ctrl: previous)'}</text>
          </g>
        );
      })()}
    </svg>
  );
}
