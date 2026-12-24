'use client';
import { useEffect, useState, type ReactNode } from 'react';

export const need = (t: string) => <p className="empty">{t}</p>;
export const Load = ({ error }: { error: string }) => (error ? <p className="err" role="alert">{error}</p> : need('Calculating…'));
export const Sel = ({ label, value, set, options }: { label: string; value: string; set: (v: string) => void; options: (readonly [string, string])[] }) => <label>{label}<select value={value} onChange={(e) => set(e.target.value)}>{options.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>;
export const Num = ({ label, value, set, min, max, step = 1 }: { label: string; value: number; set: (v: number) => void; min: number; max: number; step?: number }) => {
  const [t, setT] = useState(String(value)); useEffect(() => setT(String(value)), [value]);
  return <label>{label}<input type="number" min={min} max={max} step={step} value={t} onChange={(e) => { setT(e.target.value); const v = Number(e.target.value); if (e.target.value && v >= min && v <= max && (step < 1 || Number.isInteger(v))) set(v); }} onBlur={() => setT(String(value))} /></label>;
};
export const Table = ({ head, rows, on, narrow }: { head: ReactNode[]; rows: ReactNode[][]; on?: (i: number) => boolean; narrow?: boolean }) => <div className="scroll"><table className={`grid ${narrow ? 'narrow' : ''}`}><thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i} className={on?.(i) ? 'on' : ''}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table></div>;
export const N = ({ children }: { children: ReactNode }) => <span className="n">{children}</span>;

/** State that survives leaving the page, for example to look at a chart, until the browser tab is closed. */
const store = new Map<string, unknown>();
export function useKept<T>(id: string, init: () => T): [T, (v: T) => void] {
  const [, redraw] = useState(0), [first] = useState(init);
  return [store.has(id) ? (store.get(id) as T) : first, (v) => { store.set(id, v); redraw((n) => n + 1); }];
}
