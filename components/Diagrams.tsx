'use client';
import { useState } from 'react';
import { midpoints, navamsa, offMod, signOf } from '@/lib/astro/analysis';
import { inSign } from '@/lib/format';
import { SIGNS, pointLabel, signName, type Point, type PointKey } from '@/lib/astro/types';
import { Glyph, SvgGlyph } from './Glyph';
import { Name } from './Tables';

/** 90 degree dial: hard aspects share one place or face each other. */
export function Dial({ inner, outer, orb }: { inner: Point[]; outer: Point[] | null; orb: number }) {
  const [on, setOn] = useState<{ ring: 0 | 1; key: PointKey } | null>(null);
  const C = 250, base = (inner.find((p) => p.key === 'asc')?.lon ?? 0) % 90, at = (lon: number, r: number) => { const t = ((180 + (lon % 90) * 4 - base * 4) * Math.PI) / 180; return [C + r * Math.cos(t), C - r * Math.sin(t)] as const; };
  const rings = [{ pts: inner, tick: 175, r: 150, col: 'var(--text)' }, ...(outer ? [{ pts: outer, tick: 205, r: 178, col: 'var(--ring0)' }] : [])];
  // Close points are moved outwards or inwards in turn, so their symbols stay readable.
  const place = (pts: Point[], r: number) => { let last = -99, k = 0; return [...pts].sort((a, b) => (a.lon % 90) - (b.lon % 90)).map((p) => { const x = p.lon % 90; k = x - last < 2.6 ? k + 1 : 0; last = x; return { p, r: r - k * 22 }; }); };
  const sel = on && (on.ring ? outer : inner)?.find((p) => p.key === on.key), hit = (lon: number) => sel && Math.abs(offMod(lon - sel.lon, 45)) <= orb;
  const pics = sel ? midpoints(inner).filter((m) => hit(m.lon) && !(on!.ring === 0 && (m.a === on!.key || m.b === on!.key))) : [], lined = sel ? rings.flatMap((g, i) => g.pts.filter((p) => !(i === on!.ring && p.key === on!.key) && hit(p.lon)).map((p) => ({ i, p }))) : [];
  const line = (lon: number, a: number, b: number) => { const [x1, y1] = at(lon, a), [x2, y2] = at(lon, b); return { x1, y1, x2, y2 }; };
  return (
    <div className="diagram">
      <svg viewBox="0 0 500 500" role="img" aria-label="90 degree dial" onClick={() => setOn(null)}>
        <circle cx={C} cy={C} r={215} fill="none" stroke="var(--muted)" />{outer && <circle cx={C} cy={C} r={190} fill="none" stroke="var(--line)" />}<circle cx={C} cy={C} r={160 + (outer ? 0 : 30)} fill="none" stroke="var(--line)" />
        {Array.from({ length: 90 }, (_, i) => <line key={i} {...line(i, 215, i % 30 === 0 ? 236 : i % 5 === 0 ? 226 : 220)} stroke="var(--muted)" strokeWidth={i % 30 === 0 ? 1.6 : 0.8} />)}
        {[0, 15, 30, 45, 60, 75].map((d) => { const [x, y] = at(d + 0.001, 243); return <text key={d} x={x} y={y} fontSize={11} fill="var(--sub)" textAnchor="middle" dominantBaseline="central">{d}</text>; })}
        {sel && <g><line {...line(sel.lon, 215, -215)} stroke="var(--N)" strokeWidth={1.6} /><line {...line(sel.lon + 22.5, 215, -215)} stroke="var(--N)" strokeDasharray="3 4" /></g>}
        {pics.map((m) => { const p = inner.find((x) => x.key === m.a)!, q = inner.find((x) => x.key === m.b)!, [x1, y1] = at(p.lon, 118), [x2, y2] = at(q.lon, 118); return <line key={m.a + m.b} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--D)" strokeOpacity={0.7} />; })}
        {rings.map((g, i) => place(g.pts, i ? 200 : outer ? 148 : 176).map(({ p, r }) => { const [x, y] = at(p.lon, r), me = on?.ring === i && on.key === p.key; return (
          <g key={`${i}${p.key}`} style={{ cursor: 'pointer' }} data-dial={`${i}:${p.key}`} onMouseEnter={() => setOn({ ring: i as 0 | 1, key: p.key })} onClick={(e) => { e.stopPropagation(); setOn({ ring: i as 0 | 1, key: p.key }); }}>
            <title>{`${pointLabel(p.key)} ${(p.lon % 90).toFixed(2)}°`}</title><line {...line(p.lon, i ? 215 : outer ? 160 : 190, i ? 210 : outer ? 156 : 186)} stroke={g.col} strokeWidth={1.5} /><circle cx={x} cy={y} r={11} fill="var(--card)" fillOpacity={0.01} /><SvgGlyph k={p.key} x={x} y={y} size={20} color={me ? 'var(--N)' : g.col} /></g>); }))}
      </svg>
      <div className="side">{!sel ? <p className="hint">Point at or tap a planet. The pointer then shows what is in hard aspect to it and which midpoints fall on it.</p> : <>
        <h3><Name k={sel.key} /> {(sel.lon % 90).toFixed(2)}° on the dial</h3>
        <p>In line, conjunction to 135°:</p><ul>{lined.map(({ i, p }) => <li key={i + p.key}><Name k={p.key} />{i ? ' (outer)' : ''}</li>)}{!lined.length && <li>None</li>}</ul>
        <p>Midpoints on the pointer:</p><ul>{pics.map((m) => <li key={m.a + m.b}><Name k={m.a} /> / <Name k={m.b} /> <span className="n">{Math.abs(offMod(m.lon - sel.lon, 45)).toFixed(2)}°</span></li>)}{!pics.length && <li>None</li>}</ul></>}</div>
    </div>
  );
}

/** Whole sign chart in the South or North Indian layout. `sid` holds sidereal longitudes. */
export function VedicChart({ title, points, lagna, style, divide }: { title: string; points: { key: PointKey; sid: number; retro: boolean }[]; lagna: number | null; style: 'south' | 'north'; divide: 1 | 9 }) {
  const sign = (x: number) => (divide === 9 ? navamsa(x) : signOf(x)), first = lagna === null ? (style === 'north' ? 0 : null) : sign(lagna);
  const inS = (s: number) => points.filter((p) => p.key !== 'asc' && p.key !== 'mc' && p.key !== 'vertex' && sign(p.sid) === s);
  const cell = (s: number, cx: number, cy: number, w: number) => { const l = inS(s), n = Math.max(1, Math.floor(w / 24)); return l.map((p, i) => <g key={p.key}><title>{`${pointLabel(p.key)} ${inSign(p.sid).deg}°${String(inSign(p.sid).min).padStart(2, '0')}′ ${signName(signOf(p.sid))}${p.retro ? ', retrograde' : ''}`}</title><SvgGlyph k={p.key} x={cx + ((i % n) - (Math.min(l.length, n) - 1) / 2) * 23} y={cy + Math.floor(i / n) * 23} size={19} color={p.retro ? 'var(--bad)' : 'var(--text)'} /></g>); };
  const S = 90, st = { fill: 'none', stroke: 'var(--muted)' };
  const SOUTH: Record<number, [number, number]> = { 11: [0, 0], 0: [1, 0], 1: [2, 0], 2: [3, 0], 3: [3, 1], 4: [3, 2], 5: [3, 3], 6: [2, 3], 7: [1, 3], 8: [0, 3], 9: [0, 2], 10: [0, 1] };
  // House centres of the North Indian diamond, house 1 at the top, anticlockwise.
  const NORTH: [number, number, number][] = [[180, 78, 100], [90, 30, 110], [32, 78, 40], [90, 168, 100], [32, 258, 40], [90, 312, 110], [180, 258, 100], [270, 312, 110], [328, 258, 40], [270, 168, 100], [328, 78, 40], [270, 30, 110]];
  return (
    <figure className="vedic"><figcaption>{title}</figcaption>
      <svg viewBox="-2 -2 364 364" role="img" aria-label={title}>
        {style === 'south' ? SIGNS.map((_, s) => { const [x, y] = SOUTH[s]; return <g key={s}><rect x={x * S} y={y * S} width={S} height={S} {...st} />{first === s && <path d={`M${x * S} ${y * S + 22}L${x * S + 22} ${y * S}`} stroke="var(--accent)" strokeWidth={2} />}<SvgGlyph k={SIGNS[s]} x={x * S + S - 12} y={y * S + 13} size={15} color="var(--muted)" />{cell(s, x * S + S / 2, y * S + 38, 72)}</g>; })
          : <><rect width={360} height={360} {...st} /><path d="M0 0L360 360M360 0L0 360M180 0L360 180L180 360L0 180Z" {...st} />{NORTH.map(([x, y, w], i) => { const s = (first! + i) % 12, narrow = w === 40; return <g key={i}><text x={x} y={narrow ? y - 22 : y - 17} fontSize={12} fill="var(--accent)" textAnchor="middle">{s + 1}</text>{cell(s, x, y, w)}</g>; })}</>}
      </svg></figure>
  );
}

export function Trees({ points, hits }: { points: Point[]; hits: { a: PointKey; b: PointKey; with: PointKey; angle: number; orb: number }[] }) {
  return <div className="trees">{points.map((p) => { const l = hits.filter((h) => h.with === p.key); return <div key={p.key} className="tree"><b><Glyph k={p.key} size={20} title={pointLabel(p.key)} /></b>{l.map((h) => <div key={h.a + h.b} title={`${pointLabel(h.a)} / ${pointLabel(h.b)}, ${h.angle}°, orb ${h.orb.toFixed(2)}°`}><Glyph k={h.a} size={16} title={pointLabel(h.a)} /><i /><Glyph k={h.b} size={16} title={pointLabel(h.b)} /><small>{h.angle}° · {h.orb.toFixed(2)}</small></div>)}{!l.length && <small>None</small>}</div>; })}</div>;
}
