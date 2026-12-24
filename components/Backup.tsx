'use client';
import { useState } from 'react';
import type { Settings } from '@/lib/astro/types';
import { api } from '@/lib/client';

type File_ = { settings: Settings; phrases: unknown[] };
export function Backup({ onSettings }: { onSettings: (s: Settings) => void }) {
  const [note, setNote] = useState(''), act = async (f: () => Promise<string>) => { setNote(''); try { setNote(await f()); } catch (e) { setNote((e as Error).message); } };
  const save = () => act(async () => {
    const b = await api<File_>('/api/backup'), u = URL.createObjectURL(new Blob([JSON.stringify(b, null, 1)], { type: 'application/json' })), a = document.createElement('a');
    a.href = u; a.download = `astrology-preferences-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); return 'Backup saved to your downloads';
  });
  const load = (f: File) => act(async () => {
    let j: unknown; try { j = JSON.parse(await f.text()); } catch { throw new Error('This file is not a preferences backup'); }
    if (!confirm('Replace all preferences and your own texts with this backup? What you have now will be lost unless you save a backup first.')) return '';
    const b = await api<File_>('/api/backup', 'POST', j); onSettings(b.settings); return 'Backup restored';
  });
  return <><h3>Backup</h3><p className="hint">Preferences and your own texts. Charts are not included.</p>
    <div className="bar"><button className="btn small" onClick={() => void save()}>Save a backup</button><label className="btn small filebtn">Restore a backup<input type="file" accept=".json,application/json" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void load(f); }} /></label></div>{note && <p role="status">{note}</p>}</>;
}
