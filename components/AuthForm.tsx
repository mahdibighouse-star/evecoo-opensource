'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LocaleSwitcher } from '@/components/LocaleSwitcher';
import { useT } from '@/components/I18nProvider';
import { Wordmark } from '@/components/landing/Logo';
import { api, ApiClientError, setToken } from '@/lib/client';
import { startGoogleLogin, takeGoogleReturn } from '@/lib/google-login';

type Google = { credential: string; nonce: string; need: 'password' | 'businessName'; hint: string };

export default function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const { t } = useT();
  const router = useRouter();
  const [businessName, setBusinessName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [clientId, setClientId] = useState('');
  const [google, setGoogle] = useState<Google | null>(null);
  const signup = mode === 'signup';

  function showError(err: unknown) {
    if (err instanceof ApiClientError) setError(err.code === 'network' ? t(err.message) : err.message);
    else setError(t('errors.internal'));
    setBusy(false);
  }

  async function googleLogin(credential: string, nonce: string, extra: { password?: string; businessName?: string } = {}) {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ token: string; role: 'owner' | 'staff' }>('/api/auth/google', {
        body: { credential, nonce, ...extra },
      });
      setToken(r.token);
      router.push(r.role === 'owner' ? '/dashboard' : '/staff');
    } catch (err) {
      const need = err instanceof ApiClientError
        ? ({ google_password_required: 'password', google_business_required: 'businessName' } as const)[err.code]
        : undefined;
      if (!need) {
        // An expired or refused Google answer cannot be retried: go back to the normal form.
        if (err instanceof ApiClientError && err.code === 'google_invalid') setGoogle(null);
        showError(err);
        return;
      }
      setPassword('');
      setGoogle({ credential, nonce, need, hint: (err as ApiClientError).message });
      setBusy(false);
    }
  }

  useEffect(() => {
    const back = takeGoogleReturn();
    if (back && 'failed' in back) setError(t('errors.googleInvalid'));
    else if (back) void googleLogin(back.credential, back.nonce);
    // No answer or no client ID: the button simply stays hidden and the e-mail form works as before.
    api<{ clientId: string }>('/api/auth/google').then((r) => setClientId(r.clientId), () => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per page load: the answer is consumed on first read
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (google) {
      await googleLogin(google.credential, google.nonce, google.need === 'password' ? { password } : { businessName });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (signup) {
        const r = await api<{ token: string; businessId: string }>('/api/auth/signup', {
          body: { email, password, businessName },
        });
        setToken(r.token);
        router.push('/dashboard');
      } else {
        const r = await api<{ token: string; role: 'owner' | 'staff' }>('/api/auth/login', {
          body: { email, password },
        });
        setToken(r.token);
        router.push(r.role === 'owner' ? '/dashboard' : '/staff');
      }
    } catch (err) {
      showError(err);
    }
  }

  const showBusiness = google ? google.need === 'businessName' : signup;
  const showPassword = google ? google.need === 'password' : true;
  const newPassword = signup && !google;

  return (
    <main className="auth-wrap">
      <div className="locale-dock"><LocaleSwitcher /></div>
      <div style={{ marginBottom: 24 }}><Wordmark name={t('common.appName')} /></div>
      <form className="auth-card" onSubmit={onSubmit}>
        <h1>{t(`auth.${mode}.title`)}</h1>
        <p className="sub">{google ? google.hint : t(signup ? 'auth.subtitleSignup' : 'auth.subtitleLogin')}</p>
        {clientId && !google && (
          <>
            <button className="btn google-btn" type="button" disabled={busy} onClick={() => startGoogleLogin(clientId)}>
              <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
              </svg>
              {t('auth.google.button')}
            </button>
            <p className="auth-or">{t('auth.google.or')}</p>
          </>
        )}
        {showBusiness && (
          <div className="field">
            <label className="label" htmlFor="businessName">{t('auth.field.businessName')}</label>
            <input id="businessName" className="input" required maxLength={100} value={businessName}
              onChange={(e) => setBusinessName(e.target.value)} autoComplete="organization" />
          </div>
        )}
        {!google && (
          <div className="field">
            <label className="label" htmlFor="email">{t('auth.field.email')}</label>
            <input id="email" className="input" type="email" required value={email}
              onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </div>
        )}
        {showPassword && (
          <div className="field">
            <label className="label" htmlFor="password">{t('auth.field.password')}</label>
            <input id="password" className="input" type="password" required minLength={newPassword ? 8 : undefined}
              maxLength={200} value={password} onChange={(e) => setPassword(e.target.value)}
              autoComplete={newPassword ? 'new-password' : 'current-password'} />
            {newPassword && <span className="muted">{t('auth.field.passwordHint')}</span>}
            {!newPassword && <Link className="forgot-link" href="/forgot/">{t('auth.login.forgot')}</Link>}
          </div>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn" type="submit" disabled={busy}>
          {busy ? t('auth.submitting') : t(google ? 'auth.google.continue' : `auth.${mode}.submit`)}
        </button>
        {google ? (
          <button className="link-btn" type="button" disabled={busy} onClick={() => { setGoogle(null); setError(null); }}>
            {t('auth.google.cancel')}
          </button>
        ) : (
          <p className="muted" style={{ marginTop: 16, marginBottom: 0, textAlign: 'center' }}>
            {t(`auth.${mode}.switchPrompt`)}{' '}
            <Link href={signup ? '/login' : '/signup'}>{t(`auth.${mode}.switchLink`)}</Link>
          </p>
        )}
      </form>
      <Link className="back" href="/">{t('auth.back')}</Link>
    </main>
  );
}
