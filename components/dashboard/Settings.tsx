'use client';

import { useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiClientError, clearToken } from '@/lib/client';
import { useT } from '@/components/I18nProvider';
import PasswordStrength from '@/components/PasswordStrength';
import { authErrorText, isWrongPassword } from '@/components/auth/authError';
import s from './dashboard.module.css';

export default function Settings() {
  const { t } = useT();
  const router = useRouter();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const [asking, setAsking] = useState(false);
  const [allBusy, setAllBusy] = useState(false);
  const [allError, setAllError] = useState<string | null>(null);
  const askBtn = useRef<HTMLButtonElement>(null);
  const confirmBtn = useRef<HTMLButtonElement>(null);

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    if (next.length < 8) return setError(t('auth.reset.tooShort'));
    if (next !== confirm) return setError(t('auth.reset.mismatch'));
    setBusy(true);
    try {
      await api<unknown>('/api/auth/password/change', { body: { current, password: next } });
      setCurrent('');
      setNext('');
      setConfirm('');
      setSaved(true);
    } catch (err) {
      setError(isWrongPassword(err) ? t('dashboard.password.wrong') : authErrorText(t, err));
    } finally {
      setBusy(false);
    }
  }

  async function logoutAll() {
    setAllBusy(true);
    setAllError(null);
    try {
      await api<unknown>('/api/auth/logout-all', { method: 'POST' });
      clearToken();
      router.replace('/login/');
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        clearToken();
        router.replace('/login/');
        return;
      }
      setAllError(err instanceof ApiClientError && err.status === 429 ? t('errors.rateLimited') : t('dashboard.sessions.failed'));
      setAllBusy(false);
    }
  }

  function ask() {
    setAsking(true);
    setAllError(null);
    requestAnimationFrame(() => confirmBtn.current?.focus());
  }
  function cancel() {
    setAsking(false);
    requestAnimationFrame(() => askBtn.current?.focus());
  }

  return (
    <section className={`${s.section} ${s.panel}`} id="settings" aria-labelledby="settings-title">
      <h2 id="settings-title">{t('dashboard.settings.title')}</h2>
      <div className={s.settingsGrid}>
        <form onSubmit={changePassword} aria-labelledby="pw-title">
          <h3 id="pw-title">{t('dashboard.password.title')}</h3>
          <div className="field">
            <label className="label" htmlFor="pw-current">{t('dashboard.password.current')}</label>
            <input id="pw-current" className="input" type="password" required maxLength={200} value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
          </div>
          <div className="field">
            <label className="label" htmlFor="pw-new">{t('dashboard.password.new')}</label>
            <input id="pw-new" className="input" type="password" required minLength={8} maxLength={200} value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" aria-describedby="pw-new-strength" />
            <PasswordStrength password={next} id="pw-new-strength" />
          </div>
          <div className="field">
            <label className="label" htmlFor="pw-confirm">{t('dashboard.password.confirm')}</label>
            <input id="pw-confirm" className="input" type="password" required maxLength={200} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
          </div>
          <button className="btn" type="submit" disabled={busy}>{busy ? t('auth.submitting') : t('dashboard.password.submit')}</button>
          {saved && <p className="success" role="status">{t('dashboard.password.saved')}</p>}
          {error && <p className="error" role="alert">{error}</p>}
        </form>

        <div aria-labelledby="sessions-title" role="group">
          <h3 id="sessions-title">{t('dashboard.sessions.title')}</h3>
          <p className={s.sub} style={{ marginTop: 0 }}>{t('dashboard.sessions.intro')}</p>
          {!asking ? (
            <button ref={askBtn} className="btn btn-secondary" type="button" onClick={ask}>{t('dashboard.sessions.all')}</button>
          ) : (
            <div className={s.confirmBox} role="alertdialog" aria-labelledby="logall-title" aria-describedby="logall-body">
              <strong id="logall-title">{t('dashboard.sessions.confirmTitle')}</strong>
              <p id="logall-body" style={{ margin: '6px 0 14px' }}>{t('dashboard.sessions.confirmBody')}</p>
              <div className={s.row}>
                <button ref={confirmBtn} className="btn btn-danger" type="button" disabled={allBusy} onClick={logoutAll}>{allBusy ? t('auth.submitting') : t('dashboard.sessions.confirm')}</button>
                <button className="btn btn-secondary" type="button" disabled={allBusy} onClick={cancel}>{t('common.cancel')}</button>
              </div>
            </div>
          )}
          {allError && <p className="error" role="alert">{allError}</p>}
        </div>
      </div>
    </section>
  );
}
