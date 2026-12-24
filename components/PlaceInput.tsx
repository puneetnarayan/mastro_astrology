'use client';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/client';
import { coord } from '@/lib/format';
import type { City } from '@/lib/server/cities';

export const cityName = (c: City) => [c.name, c.region, c.country].filter(Boolean).join(', ');

/** City search box with a keyboard-friendly list. */
export function PlaceInput({ value, onType, onPick, none }: { value: string; onType: (v: string) => void; onPick: (c: City) => void; none: string }) {
  const [cities, setCities] = useState<City[] | null>(null);
  const [active, setActive] = useState(0);
  const typed = useRef(false);
  useEffect(() => {
    if (!typed.current || value.trim().length < 2) { setCities(null); return; }
    const c = new AbortController(), t = setTimeout(() => {
      api<City[]>(`/api/cities?q=${encodeURIComponent(value)}`, 'GET', undefined, c.signal).then((r) => { setCities(r); setActive(0); }).catch(() => {});
    }, 180);
    return () => { clearTimeout(t); c.abort(); };
  }, [value]);
  const pick = (c: City) => { typed.current = false; setCities(null); onPick(c); };
  return (
    <div className="wide combo">
      <label>Place<input role="combobox" aria-expanded={!!cities} aria-controls="cities" autoComplete="off" placeholder="Type a city, for example Springfield, IL" maxLength={120} value={value}
        onChange={(e) => { typed.current = true; onType(e.target.value); }}
        onKeyDown={(e) => {
          if (!cities?.length) return;
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => (a + 1) % cities.length); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (a + cities.length - 1) % cities.length); }
          if (e.key === 'Enter') { e.preventDefault(); pick(cities[active]); }
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setCities(null); }
        }} /></label>
      {cities && <ul id="cities" role="listbox">{cities.length === 0 && <li className="none">{none}</li>}
        {cities.map((c, i) => <li key={i} role="option" data-raw aria-selected={i === active} onMouseDown={(e) => { e.preventDefault(); pick(c); }}><b>{c.name}</b> {[c.region, c.country].filter(Boolean).join(', ')}<small>{coord(c.lat, 'N', 'S')} {coord(c.lon, 'E', 'W')}</small></li>)}</ul>}
    </div>
  );
}
