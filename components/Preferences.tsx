'use client';
import { useState } from 'react';
import { api } from '@/lib/client';
import { ASPECTS, ASPECT_KEYS, AYANAMSHAS, BODIES, BODY_KEYS, DEFAULT_SETTINGS, HOUSE_SYSTEMS, METHODS, METHOD_KEYS, type HouseSystem, type Method, type Settings } from '@/lib/astro/types';
import { LANGS, type Lang } from '@/lib/interpret/corpus';
import { Backup } from './Backup';
import { MethodOptions } from './ForecastBar';
import { Glyph } from './Glyph';

const FACTORS = { fast: 'Fast: Sun, Moon, Mercury, Venus, asteroids, Black Moon, angles', mars: 'Mars', medium: 'Jupiter, Saturn, Nodes', slow: 'Slow: Uranus, Neptune, Pluto, Chiron, Pholus' } as const;

export function HouseSelect({ s, set }: { s: Settings; set: (p: Partial<Settings>) => void }) {
  return <select aria-label="House system" value={s.houseSystem} onChange={(e) => set({ houseSystem: e.target.value as HouseSystem })}>{Object.entries(HOUSE_SYSTEMS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>;
}
export function ZodiacSelect({ s, set }: { s: Settings; set: (p: Partial<Settings>) => void }) {
  return <select aria-label="Zodiac" value={s.zodiac === 'tropical' ? 'tropical' : s.ayanamsha} onChange={(e) => set(e.target.value === 'tropical' ? { zodiac: 'tropical' } : { zodiac: 'sidereal', ayanamsha: Number(e.target.value) })}>
    <option value="tropical">Tropical</option><optgroup label="Sidereal">{Object.entries(AYANAMSHAS).map(([k, v]) => <option key={k} value={k}>Sidereal: {v}</option>)}</optgroup></select>;
}

export function Preferences({ s, set }: { s: Settings; set: (p: Partial<Settings>) => void }) {
  const chk = (k: 'vertex' | 'trueNode' | 'trueLilith' | 'ascLeft' | 'fullHouseLines' | 'showAspects', label: string) => <label className="chk"><input type="checkbox" checked={s[k]} onChange={(e) => set({ [k]: e.target.checked })} />{label}</label>;
  const [setOf, setSetOf] = useState<'natal' | Method>('natal');
  const orbs = setOf === 'natal' ? s.orbs : s.orbSets[setOf];
  const setOrb = (k: (typeof ASPECT_KEYS)[number], v: Partial<{ show: boolean; orb: number }>) => { const n = { ...orbs, [k]: { ...orbs[k], ...v } }; set(setOf === 'natal' ? { orbs: n } : { orbSets: { ...s.orbSets, [setOf]: n } }); };
  const num = (v: string, max: number) => Math.min(max, Math.max(0, Number(v) || 0));
  return (
    <section className="page prefs">
      <div className="card"><h3>Calculation</h3>
        <label>House system<HouseSelect s={s} set={set} /></label>
        <label>Zodiac<ZodiacSelect s={s} set={set} /></label>
        {chk('trueNode', 'True lunar node (off: mean node)')}{chk('trueLilith', 'True Black Moon (off: mean)')}
        <h3>Appearance</h3>
        <label>Language<select value={s.language} onChange={(e) => set({ language: e.target.value as Lang })}>{Object.entries(LANGS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label>Colours<select value={s.theme} onChange={(e) => set({ theme: e.target.value as Settings['theme'] })}><option value="auto">Same as device</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
        {chk('ascLeft', 'Ascendant on the left (off: Aries on the left)')}{chk('fullHouseLines', 'House lines to the centre')}{chk('showAspects', 'Show all aspects')}
        <button className="btn small" onClick={() => { if (confirm('Reset all preferences to their defaults?')) set(DEFAULT_SETTINGS); }}>Reset preferences</button>
        <Backup onSettings={set} />
      </div>
      <div className="card"><h3>Points shown</h3>
        <div className="cols">{BODY_KEYS.map((k) => <label key={k} className="chk"><input type="checkbox" checked={s.bodies.includes(k)} onChange={(e) => set({ bodies: BODY_KEYS.filter((b) => (b === k ? e.target.checked : s.bodies.includes(b))) })} /><Glyph k={k} />{BODIES[k].label}</label>)}{chk('vertex', 'Vertex')}</div>
      </div>
      <div className="card"><h3>Aspects and orbs</h3>
        <label>Orbs for<select value={setOf} onChange={(e) => setSetOf(e.target.value as 'natal' | Method)}><option value="natal">Natal chart</option>{METHOD_KEYS.map((m) => <option key={m} value={m}>{METHODS[m]} to natal</option>)}</select></label>
        <table className="grid narrow"><thead><tr><th>Show</th><th>Aspect</th><th>Angle</th><th>Orb (°)</th></tr></thead><tbody>{ASPECT_KEYS.map((k) => (
          <tr key={k}><td className="c"><input type="checkbox" aria-label={`Show ${ASPECTS[k].label}`} checked={orbs[k].show} onChange={(e) => setOrb(k, { show: e.target.checked })} /></td>
            <td><span className={`nm asp-${ASPECTS[k].nature}`}><Glyph k={k} />{ASPECTS[k].label}</span></td><td className="n">{ASPECTS[k].angle}°</td>
            <td><input type="number" aria-label={`${ASPECTS[k].label} orb`} min={0} max={15} step={0.25} value={orbs[k].orb} onChange={(e) => setOrb(k, { orb: num(e.target.value, 15) })} /></td></tr>))}</tbody></table>
      </div>
      <div className="card"><h3>Orb method</h3>
        <label className="chk"><input type="radio" name="om" checked={s.orbMode === 'angle'} onChange={() => set({ orbMode: 'angle' })} />By aspect only</label>
        <label className="chk"><input type="radio" name="om" checked={s.orbMode === 'planet'} onChange={() => set({ orbMode: 'planet' })} />By aspect, multiplied by the factor of the slower point</label>
        {(Object.keys(FACTORS) as (keyof typeof FACTORS)[]).map((k) => <label key={k} className="row"><span>{FACTORS[k]}</span><input type="number" min={0} max={2} step={0.05} disabled={s.orbMode === 'angle'} value={s.factors[k]} onChange={(e) => set({ factors: { ...s.factors, [k]: num(e.target.value, 2) } })} /></label>)}
        <Password />
      </div>
      <div className="card"><MethodOptions s={s} set={set} /></div>
    </section>
  );
}

function Password() {
  const [cur, setCur] = useState(''), [next, setNext] = useState(''), [msg, setMsg] = useState('');
  return (
    <form onSubmit={async (e) => { e.preventDefault(); try { await api('/api/auth/password', 'POST', { current: cur, next }); setMsg('Password changed. Other devices were signed out.'); setCur(''); setNext(''); } catch (x) { setMsg((x as Error).message); } }}>
      <h3>Password</h3>
      <label>Current password<input type="password" autoComplete="current-password" required value={cur} onChange={(e) => setCur(e.target.value)} /></label>
      <label>New password<input type="password" autoComplete="new-password" minLength={10} required value={next} onChange={(e) => setNext(e.target.value)} /></label>
      <button className="btn small">Change password</button>{msg && <p role="status">{msg}</p>}
    </form>
  );
}
