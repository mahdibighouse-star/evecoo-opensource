'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { LocaleSwitcher } from '@/components/LocaleSwitcher';
import { useT } from '@/components/I18nProvider';
import { Wordmark } from '@/components/landing/Logo';
import PasswordStrength from '@/components/PasswordStrength';
import { api } from '@/lib/client';
import { authErrorText, isResetInvalid } from '@/components/auth/authError';

type View = 'loading' | 'form' | 'invalid' | 'done';

export default function ResetForm() {
  const { t } = useT();
  const [token, setToken] = useState('');
  const [view, setView] = useState<View>('loading');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // Static export: the token only exists in the browser URL.
    const tk = new URLSearchParams(window.location.search).get('token') ?? '';
    setToken(tk);
    setView(tk ? 'form' : 'invalid');
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError(t('auth.reset.tooShort'));
    if (password !== confirm) return setError(t('auth.reset.mismatch'));
    setBusy(true);
    try {
      await api<{ ok: true }>('/api/auth/password/reset', { body: { token, password } });
      setPassword('');
      setConfirm('');
      setView('done');
    } catch (err) {
      if (isResetInvalid(err)) setView('invalid');
      else setError(authErrorText(t, err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-wrap">
      <div className="locale-dock"><LocaleSwitcher /></div>
      <div style={{ marginBottom: 24 }}><Wordmark name={t('common.appName')} /></div>
      {view === 'loading' && <p className="muted">{t('common.loading')}</p>}
      {view === 'invalid' && (
        <div className="auth-card" role="alert">
          <h1>{t('auth.reset.invalidTitle')}</h1>
          <p className="sub">{t('auth.reset.invalidBody')}</p>
          <Link className="btn" href="/forgot/">{t('auth.reset.requestNew')}</Link>
        </div>
      )}
      {view === 'done' && (
        <div className="auth-card">
          <h1>{t('auth.reset.title')}</h1>
          <p className="success" role="status" style={{ textAlign: 'center', lineHeight: 1.5 }}>{t('auth.reset.success')}</p>
          <Link className="btn" href="/login/">{t('auth.reset.toLogin')}</Link>
        </div>
      )}
      {view === 'form' && (
        <form className="auth-card" onSubmit={onSubmit}>
          <h1>{t('auth.reset.title')}</h1>
          <p className="sub">{t('auth.reset.subtitle')}</p>
          <div className="field">
            <label className="label" htmlFor="new-password">{t('auth.reset.password')}</label>
            <input id="new-password" className="input" type="password" required minLength={8} maxLength={200} value={password}
              onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" aria-describedby="pw-strength" />
            <PasswordStrength password={password} id="pw-strength" />
          </div>
          <div className="field">
            <label className="label" htmlFor="confirm-password">{t('auth.reset.confirm')}</label>
            <input id="confirm-password" className="input" type="password" required maxLength={200} value={confirm}
              onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn" type="submit" disabled={busy}>{busy ? t('auth.submitting') : t('auth.reset.submit')}</button>
        </form>
      )}
      <Link className="back" href="/login/">{t('auth.forgot.back')}</Link>
    </main>
  );
}
