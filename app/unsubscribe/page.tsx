'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/client';
import { useT } from '@/components/I18nProvider';
import { errorText } from '@/components/dashboard/errorText';

// A button, not an automatic call: mail scanners open links and must not unsubscribe people.
export default function UnsubscribePage() {
  const { t } = useT();
  const [token, setToken] = useState<string | null>(null);
  const [state, setState] = useState<'ask' | 'busy' | 'done'>('ask');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setToken(new URLSearchParams(window.location.search).get('t') ?? ''), []);

  async function stop() {
    setState('busy');
    setError(null);
    try {
      await api(`/api/public/unsubscribe/${encodeURIComponent(token ?? '')}`, { method: 'POST' });
      setState('done');
    } catch (e) {
      setError(errorText(t, e));
      setState('ask');
    }
  }

  return (
    <main className="auth-wrap">
      <div className="auth-card">
        <h1>{t('unsub.title')}</h1>
        {token === '' ? <p className="error" role="alert">{t('unsub.bad')}</p>
          : state === 'done' ? <p className="success" role="status">{t('unsub.done')}</p>
          : <>
              <p>{t('unsub.body')}</p>
              <button className="btn" type="button" disabled={!token || state === 'busy'} onClick={stop}>{t('unsub.cta')}</button>
            </>}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
    </main>
  );
}
