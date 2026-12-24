'use client';
import { useState } from 'react';
import { api } from '@/lib/client';

export function AuthForm({ mode }: { mode: 'login' | 'setup' }) {
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  return (
    <main className="auth"><form className="card" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError('');
      const f = new FormData(e.currentTarget);
      // The code sits after # so it is never sent in a URL or written to server logs.
      try { await api(`/api/auth/${mode}`, 'POST', { email: f.get('email'), password: f.get('password'), ...(mode === 'setup' ? { code: location.hash.slice(1) } : {}) }); location.href = '/'; }
      catch (x) { setError((x as Error).message); setBusy(false); }
    }}>
      <h1>{mode === 'login' ? 'Sign in' : 'Create your account'}</h1>
      {mode === 'setup' && <p>This link works once. After that, sign-up is closed for good.</p>}
      <label>Email<input name="email" type="email" autoComplete="username" required autoFocus /></label>
      <label>Password{mode === 'setup' && ' (at least 10 characters)'}<input name="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'setup' ? 10 : undefined} required /></label>
      {error && <p className="err" role="alert">{error}</p>}
      <button className="btn primary" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
    </form></main>
  );
}
