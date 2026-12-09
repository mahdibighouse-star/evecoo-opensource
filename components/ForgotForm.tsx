'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { LocaleSwitcher } from '@/components/LocaleSwitcher';
import { useT } from '@/components/I18nProvider';
import { Wordmark } from '@/components/landing/Logo';
import { api } from '@/lib/client';
import { authErrorText } from '@/components/auth/authError';

export default function ForgotForm() {
  const { t } = useT();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api<{ ok: true }>('/api/auth/password/forgot', { body: { email: email.trim() } });
      setSent(true);
    } catch (err) {
      setError(authErrorText(t, err, 'errors.validation.email'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-wrap">
      <div className="locale-dock"><LocaleSwitcher /></div>
      <div style={{ marginBottom: 24 }}><Wordmark name={t('common.appName')} /></div>
      <form className="auth-card" onSubmit={onSubmit} noValidate={false}>
        <h1>{t('auth.forgot.title')}</h1>
        {sent ? (
          <>
            <p className="success" role="status" style={{ textAlign: 'center', lineHeight: 1.5 }}>{t('auth.forgot.sent')}</p>
            <p style={{ textAlign: 'center', marginBottom: 0 }}><Link className="btn btn-secondary" href="/login/">{t('auth.forgot.back')}</Link></p>
          </>
        ) : (
          <>
            <p className="sub">{t('auth.forgot.subtitle')}</p>
            <div className="field">
              <label className="label" htmlFor="email">{t('auth.field.email')}</label>
              <input id="email" className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </div>
            {error && <p className="error" role="alert">{error}</p>}
            <button className="btn" type="submit" disabled={busy}>{busy ? t('auth.submitting') : t('auth.forgot.submit')}</button>
            <p className="muted" style={{ marginTop: 16, marginBottom: 0, textAlign: 'center' }}>
              <Link href="/login/">{t('auth.forgot.back')}</Link>
            </p>
          </>
        )}
      </form>
      <Link className="back" href="/">{t('auth.back')}</Link>
    </main>
  );
}
