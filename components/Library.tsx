'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client';
import { birthDate, birthTime } from '@/lib/format';
import type { ChartDb, SavedChart } from '@/lib/server/store';

/** Chart databases: browse, open, edit, duplicate, move and delete. */
export function Library({ databases, refreshDbs, dbId, setDbId, onOpen, onEdit, onDeleted, onNew }: {
  databases: ChartDb[]; refreshDbs: () => Promise<void>; dbId: string; setDbId: (id: string) => void;
  onOpen: (c: SavedChart) => void; onEdit: (c: SavedChart) => void; onDeleted: (id: string) => void; onNew: () => void;
}) {
  const [charts, setCharts] = useState<SavedChart[] | null>(null);
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  const db = databases.find((d) => d.id === dbId);
  const visible = databases.filter((d) => !d.hidden || d.id === dbId), hidden = databases.filter((d) => d.hidden);

  const load = useCallback(async () => { try { setCharts(await api<SavedChart[]>(`/api/charts?database=${dbId}`)); } catch (e) { setError((e as Error).message); } }, [dbId]);
  useEffect(() => { setCharts(null); void load(); }, [load]);
  const act = async (fn: () => Promise<unknown>) => { setError(''); try { await fn(); await refreshDbs(); } catch (e) { setError((e as Error).message); } };

  const create = () => { const name = prompt('Name of the new database'); if (name?.trim()) void act(async () => setDbId((await api<ChartDb>('/api/databases', 'POST', { name })).id)); };
  const rename = () => { const name = prompt('New name', db!.name); if (name?.trim()) void act(() => api(`/api/databases/${dbId}`, 'PATCH', { name })); };
  const other = () => databases.find((d) => !d.hidden && d.id !== dbId)?.id;
  const hide = () => { const o = other(); if (o) void act(async () => { await api(`/api/databases/${dbId}`, 'PATCH', { hidden: true }); setDbId(o); }); };
  const remove = () => {
    if (confirm(`Delete "${db!.name}" and its ${db!.count} chart(s)? This cannot be undone.`)) void act(async () => {
      await api(`/api/databases/${dbId}`, 'DELETE'); charts?.forEach((c) => onDeleted(c.id)); setDbId(other() ?? databases.find((d) => d.id !== dbId)!.id);
    });
  };
  const copy = (c: SavedChart, databaseId: string, name: string) => act(async () => { const { id: _, ...rest } = c; await api('/api/charts', 'POST', { ...rest, databaseId, name }); await load(); });
  const del = (c: SavedChart) => { if (confirm(`Delete the chart "${c.name}"? This cannot be undone.`)) void act(async () => { await api(`/api/charts/${c.id}`, 'DELETE'); onDeleted(c.id); await load(); }); };

  const rows = charts?.filter((c) => `${c.name} ${c.birth.place} ${c.notes}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <section className="page">
      <div className="bar">
        <label className="inline">Database <select value={dbId} onChange={(e) => setDbId(e.target.value)}>{visible.map((d) => <option key={d.id} value={d.id} data-raw>{d.name} ({d.count})</option>)}</select></label>
        <button className="btn small" onClick={create}>New database</button>
        <button className="btn small" onClick={rename} disabled={!db || db.builtin}>Rename</button>
        <button className="btn small" onClick={hide} disabled={!other()}>Hide</button>
        <button className="btn small" onClick={remove} disabled={!db || db.builtin}>Delete</button>
        {hidden.length > 0 && <select aria-label="Show a hidden database" value="" onChange={(e) => { const id = e.target.value; void act(async () => { await api(`/api/databases/${id}`, 'PATCH', { hidden: false }); setDbId(id); }); }}>
          <option value="">Hidden databases ({hidden.length})</option>{hidden.map((d) => <option key={d.id} value={d.id}>Show {d.name}</option>)}</select>}
        <input type="search" className="grow" placeholder="Search name, place or notes" aria-label="Search charts" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn primary" onClick={onNew}>New chart</button>
      </div>
      {error && <p className="err" role="alert">{error}</p>}
      {!rows ? <p className="empty">Loading…</p> : rows.length === 0 ? <p className="empty">{q ? 'No chart matches your search.' : 'No charts in this database yet.'}</p> : (
        <div className="scroll"><table className="grid">
          <thead><tr><th>Name</th><th>Date</th><th>Time</th><th>Place</th><th>Notes</th><th>Actions</th></tr></thead>
          <tbody>{rows.map((c) => (
            <tr key={c.id} onDoubleClick={() => onOpen(c)}>
              <td><button className="link" onClick={() => onOpen(c)} data-raw>{c.name}</button></td><td className="n">{birthDate(c.birth)}</td><td className="n">{birthTime(c.birth)}</td><td data-raw>{c.birth.place}</td><td className="wrap">{c.notes}</td>
              <td className="acts"><button className="btn small" onClick={() => onEdit(c)}>Edit</button>
                <button className="btn small" onClick={() => void copy(c, dbId, `${c.name} (copy)`.slice(0, 120))}>Duplicate</button>
                <select aria-label={`Copy ${c.name} to another database`} value="" onChange={(e) => void copy(c, e.target.value, c.name)}><option value="">Copy to…</option>{databases.filter((d) => d.id !== dbId && !d.hidden).map((d) => <option key={d.id} value={d.id} data-raw>{d.name}</option>)}</select>
                <button className="btn small danger" onClick={() => del(c)}>Delete</button></td>
            </tr>))}</tbody></table></div>)}
    </section>
  );
}
