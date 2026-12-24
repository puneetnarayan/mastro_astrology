'use client';
import { dms, inSign } from '@/lib/format';
import { ASPECTS, pointLabel, signName, type Aspect, type ChartResult, type PointKey, type RingResult } from '@/lib/astro/types';
import { Glyph } from './Glyph';

export function Pos({ lon }: { lon: number }) {
  const s = inSign(lon), p = (n: number) => String(n).padStart(2, '0');
  return <span className="pos"><b>{p(s.deg)}°</b><Glyph k={s.name} size={15} title={signName(s.sign)} />{p(s.min)}′{p(s.sec)}″</span>;
}
export const Name = ({ k }: { k: PointKey }) => <span className="nm"><Glyph k={k} size={16} />{pointLabel(k)}</span>;

type P = { chart: ChartResult; focus?: string | null; onFocus?: (k: string | null) => void };
/** An extra wheel; `index` is 0 for the middle wheel and 1 for the outer one. */
type RP = { ring: RingResult; index: number; focus?: string | null; onFocus?: (k: string | null) => void };

export function Positions({ chart, focus, onFocus }: P) {
  const angle = (k: PointKey) => k === 'asc' || k === 'mc' || k === 'vertex';
  return (
    <table className="grid">
      <thead><tr><th>Point</th><th>Longitude</th><th>House</th><th>Speed/day</th><th>Latitude</th><th>Declination</th><th>Right asc.</th></tr></thead>
      <tbody>{chart.points.map((p) => (
        <tr key={p.key} className={focus === p.key ? 'on' : ''} onClick={() => onFocus?.(focus === p.key ? null : p.key)}>
          <td><Name k={p.key} /></td>
          <td className="n"><Pos lon={p.lon} />{p.speed < 0 && <em className="retro" title="Retrograde">R</em>}</td>
          <td className="n c">{p.house ?? '–'}</td>
          <td className="n">{angle(p.key) ? '–' : dms(p.speed, true)}</td>
          <td className="n">{angle(p.key) ? '–' : dms(p.lat, true)}</td>
          <td className="n">{dms(p.dec, true)}</td>
          <td className="n">{dms(p.ra)}</td>
        </tr>))}
      </tbody>
    </table>
  );
}

export function Houses({ chart }: P) {
  if (!chart.cusps) return <p className="empty">Houses need a birth time.</p>;
  return (
    <table className="grid narrow">
      <thead><tr><th>House</th><th>Cusp</th><th>Points in house</th></tr></thead>
      <tbody>{chart.cusps.map((c, i) => (
        <tr key={i}><td className="c">{i + 1}</td><td className="n"><Pos lon={c} /></td>
          <td>{chart.points.filter((p) => p.house === i + 1 && p.key !== 'asc' && p.key !== 'mc').map((p) => <Glyph key={p.key} k={p.key} size={17} title={pointLabel(p.key)} />)}</td></tr>))}
      </tbody>
    </table>
  );
}

export function RingPositions({ ring, index, focus, onFocus }: RP) {
  return (
    <table className="grid">
      <thead><tr><th>Point</th><th>Longitude</th><th>Natal house</th><th>Own house</th><th>Declination</th></tr></thead>
      <tbody>{ring.points.map((p) => { const id = `${index}:${p.key}`; return (
        <tr key={id} className={focus === id ? 'on' : ''} onClick={() => onFocus?.(focus === id ? null : id)}>
          <td><Name k={p.key} /></td><td className="n"><Pos lon={p.lon} />{p.speed < 0 && <em className="retro" title="Retrograde">R</em>}</td>
          <td className="n c">{p.natalHouse ?? '–'}</td><td className="n c">{ring.cusps ? p.house ?? '–' : '–'}</td><td className="n">{ring.arc === null ? dms(p.dec, true) : '–'}</td>
        </tr>); })}</tbody>
    </table>
  );
}
export function RingHouses({ ring }: { ring: RingResult }) {
  if (!ring.cusps) return <p className="empty">This wheel has no houses.</p>;
  return <table className="grid narrow"><thead><tr><th>House</th><th>Cusp</th></tr></thead><tbody>{ring.cusps.map((c, i) => <tr key={i}><td className="c">{i + 1}</td><td className="n"><Pos lon={c} /></td></tr>)}</tbody></table>;
}
export function CrossGrid({ ring, index, chart, focus, onFocus }: RP & { chart: ChartResult }) {
  const by = new Map(ring.toNatal.map((a) => [`${a.a}|${a.b}`, a])), nat = chart.points;
  const head = (id: string, k: PointKey, who: string) => <button key={id} className={`cell head ${focus === id ? 'hot' : ''}`} title={`${who} ${pointLabel(k)}`} onClick={() => onFocus?.(focus === id ? null : id)}><Glyph k={k} size={17} title={`${who} ${pointLabel(k)}`} /></button>;
  return (
    <div className="agrid" role="table" aria-label="Aspects to the natal chart">
      <div role="row"><div className="cell" />{nat.map((n) => head(n.key, n.key, 'Natal'))}</div>
      {ring.points.map((p) => { const id = `${index}:${p.key}`; return (
        <div role="row" key={id}>{head(id, p.key, ring.method)}
          {nat.map((n) => { const a = by.get(`${p.key}|${n.key}`); return (
            <div role="cell" key={n.key} className={`cell ${focus === id || focus === n.key ? 'hot' : ''} ${a ? `asp-${ASPECTS[a.type].nature}` : ''}`} title={a && `${ring.method} ${pointLabel(p.key)} ${ASPECTS[a.type].label.toLowerCase()} natal ${pointLabel(n.key)}, orb ${dms(a.orb)}`}>
              {a && <><Glyph k={a.type} size={14} /><small>{a.orb.toFixed(1)}{a.applying === null ? '' : a.applying ? 'a' : 's'}</small></>}</div>); })}
        </div>); })}
      <p className="hint">Rows: {ring.label}. Columns: natal points.</p>
    </div>
  );
}
export function CrossList({ ring, index, focus }: RP) {
  const list = ring.toNatal.filter((a) => !focus || focus === `${index}:${a.a}` || focus === a.b).sort((x, y) => x.orb - y.orb);
  if (!list.length) return <p className="empty">No aspects to the natal chart within the current orbs.</p>;
  return (
    <table className="grid">
      <thead><tr><th>{ring.method} point</th><th>Aspect</th><th>Natal point</th><th>Orb</th><th>Motion</th></tr></thead>
      <tbody>{list.map((a) => (
        <tr key={a.a + a.b}><td><Name k={a.a} /></td><td><span className={`nm asp-${ASPECTS[a.type].nature}`}><Glyph k={a.type} size={14} />{ASPECTS[a.type].label}</span></td>
          <td><Name k={a.b} /></td><td className="n">{dms(a.orb)}</td><td>{state(a)}</td></tr>))}</tbody>
    </table>
  );
}

const state = (a: Aspect) => (a.applying === null ? '–' : a.applying ? 'Applying' : 'Separating');

export function AspectList({ chart, focus }: P) {
  const list = chart.aspects.filter((a) => !focus || a.a === focus || a.b === focus).sort((x, y) => x.orb - y.orb);
  if (!list.length) return <p className="empty">No aspects within the current orbs.</p>;
  return (
    <table className="grid">
      <thead><tr><th>Point</th><th>Aspect</th><th>Point</th><th>Orb</th><th>Motion</th></tr></thead>
      <tbody>{list.map((a) => (
        <tr key={a.a + a.b}><td><Name k={a.a} /></td><td><span className={`nm asp-${ASPECTS[a.type].nature}`}><Glyph k={a.type} size={14} />{ASPECTS[a.type].label}</span></td>
          <td><Name k={a.b} /></td><td className="n">{dms(a.orb)}</td><td>{state(a)}</td></tr>))}
      </tbody>
    </table>
  );
}

export function AspectGrid({ chart, focus, onFocus }: P) {
  const by = new Map(chart.aspects.flatMap((a) => [[`${a.a}|${a.b}`, a], [`${a.b}|${a.a}`, a]] as const));
  const pts = chart.points;
  return (
    <div className="agrid" role="table" aria-label="Aspect grid">
      {pts.map((p, r) => (
        <div role="row" key={p.key}>
          {pts.slice(0, r).map((q) => {
            const a = by.get(`${p.key}|${q.key}`), hot = focus === p.key || focus === q.key;
            return <div role="cell" key={q.key} className={`cell ${hot ? 'hot' : ''} ${a ? `asp-${ASPECTS[a.type].nature}` : ''}`}
              title={a ? `${pointLabel(q.key)} ${ASPECTS[a.type].label.toLowerCase()} ${pointLabel(p.key)}, orb ${dms(a.orb)}` : undefined}>
              {a && <><Glyph k={a.type} size={14} /><small>{a.orb.toFixed(1)}{a.applying === null ? '' : a.applying ? 'a' : 's'}</small></>}
            </div>;
          })}
          <button className={`cell head ${focus === p.key ? 'hot' : ''}`} title={pointLabel(p.key)} onClick={() => onFocus?.(focus === p.key ? null : p.key)}><Glyph k={p.key} size={17} title={pointLabel(p.key)} /></button>
        </div>
      ))}
      <p className="hint">Number: orb in degrees. a = applying, s = separating.</p>
    </div>
  );
}
