'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api } from '@/lib/client';
import { useT } from '@/components/I18nProvider';
import { errorText } from './errorText';
import s from './dashboard.module.css';

type KeyRow = { id: string; label: string; createdAt: string; revokedAt: string | null };

export default function ConnectKeys() {
  const { t } = useT();
  const [list, setList] = useState<KeyRow[] | null>(null);
  const [label, setLabel] = useState('');
  const [newKey, setNewKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api<{ keys: KeyRow[] }>('/api/connect/keys').then((r) => setList(r.keys), (e) => setError(errorText(t, e)));
  }, [t]);
  useEffect(load, [load]);

  async function create(ev: FormEvent) {
    ev.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ key: string }>('/api/connect/keys', { method: 'POST', body: { label } });
      setNewKey(r.key);
      setLabel('');
      load();
    } catch (e) {
      setError(errorText(t, e));
    } finally {
      setBusy(false);
    }
  }

  async function revoke(id: string) {
    setError(null);
    try {
      await api(`/api/connect/keys/${encodeURIComponent(id)}`, { method: 'DELETE' });
      load();
    } catch (e) {
      setError(errorText(t, e));
    }
  }

  return (
    <section className={`${s.section} ${s.panel}`} id="connect">
      <h2>{t('dashboard.connect.title')}</h2>
      <p className={s.sub}>{t('dashboard.connect.intro')}</p>
      <div className={s.msgGrid}>
        <div>
          <form onSubmit={create}>
            <div className="field">
              <label className="label" htmlFor="connect-label">{t('dashboard.connect.label')}</label>
              <input id="connect-label" className="input" maxLength={60} value={label} required onChange={(e) => setLabel(e.target.value)} />
            </div>
            <button className="btn" type="submit" disabled={busy}>{t('dashboard.connect.create')}</button>
          </form>
          {newKey && (
            <div role="status">
              <p className="success">{t('dashboard.connect.copyNow')}</p>
              <input className="input" readOnly value={newKey} onFocus={(e) => e.target.select()} aria-label={t('dashboard.connect.label')} />
            </div>
          )}
          {error && <p className="error" role="alert">{error}</p>}
        </div>
        <div>
          <h3>{t('dashboard.connect.listTitle')}</h3>
          {!list && !error && <p className="muted">{t('common.loading')}</p>}
          {list && list.length === 0 && <p className="muted">{t('dashboard.connect.empty')}</p>}
          {list && list.length > 0 && (
            <ul className={s.list} style={{ gap: 0 }}>
              {list.map((k) => (
                <li className={s.person} key={k.id}>
                  {k.label}
                  {k.revokedAt
                    ? <span className="muted"> · {t('dashboard.connect.revoked')}</span>
                    : <button className="btn btn-secondary" style={{ marginLeft: 'auto' }} onClick={() => revoke(k.id)}>{t('dashboard.connect.revoke')}</button>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
