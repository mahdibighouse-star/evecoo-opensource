'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api, useSession } from '@/lib/client';
import { formatDate } from '@/lib/i18n';
import type { Client, Shop } from '@/lib/types';
import { LocaleSwitcher } from '@/components/LocaleSwitcher';
import { useT } from '@/components/I18nProvider';
import ClientTable, { clientsCsv, filterClients } from '@/components/dashboard/ClientTable';
import { errorText } from '@/components/dashboard/errorText';
import s from '@/components/dashboard/dashboard.module.css';

/** Biome team only (the API answers 404 to everyone else): every shop, its owner's e-mail, its clients and its plan. */
export default function AdminPage() {
  const { t, locale } = useT();
  const { user, loading } = useSession();
  const [shops, setShops] = useState<Shop[] | null>(null);
  const [shop, setShop] = useState<Shop | null>(null);
  const [clients, setClients] = useState<Client[] | null>(null);
  const [q, setQ] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api<Shop[]>('/api/admin/shops').then(setShops, (e) => setError(errorText(t, e))), [t]);
  useEffect(() => {
    if (user?.admin) load();
  }, [user, load]);

  async function show(target: Shop | null) {
    setShop(target);
    setClients(null);
    setQ('');
    setError(null);
    if (!target) return;
    try {
      setClients(await api<Client[]>(`/api/admin/shops/${encodeURIComponent(target.id)}/clients`));
    } catch (e) {
      setError(errorText(t, e));
    }
  }

  async function setPlan(x: Shop) {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/admin/shops/${encodeURIComponent(x.id)}/plan`, { method: 'PUT', body: { plan: x.plan === 'pro' ? 'free' : 'pro' } });
      await load();
    } catch (e) {
      setError(errorText(t, e));
    } finally {
      setBusy(false);
    }
  }

  const n = q.trim().toLowerCase();
  const list = (shops ?? []).filter((x) => !n || x.name.toLowerCase().includes(n) || x.email.toLowerCase().includes(n));
  const shown = clients ? filterClients(clients, q) : [];

  return (
    <main className={s.main}>
      <div className="locale-dock"><LocaleSwitcher /></div>
      <div className={s.stack} style={{ margin: '0 auto' }}>
        <header className={s.header}>
          <h1>{t('admin.title')}</h1>
          <p>{t('admin.intro')}</p>
          <p><Link href="/dashboard/">{t('admin.back')}</Link></p>
        </header>
        {loading && <p className="muted">{t('common.loading')}</p>}
        {!loading && !user?.admin && <p className="error" role="alert">{t('admin.denied')}</p>}
        {error && <p className="error" role="alert">{error}</p>}

        {user?.admin && !shop && (
          <section className={s.panel}>
            <h2>{t('admin.shops')}{shops && ` (${shops.length})`}</h2>
            <div className={s.toolbar}>
              <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('admin.search')} aria-label={t('admin.search')} />
            </div>
            {!shops && !error && <p className="muted">{t('common.loading')}</p>}
            {shops && (
              <table className={s.table}>
                <thead>
                  <tr>
                    <th>{t('admin.col.shop')}</th>
                    <th>{t('clients.col.email')}</th>
                    <th>{t('clients.col.since')}</th>
                    <th>{t('admin.col.clients')}</th>
                    <th>{t('admin.col.plan')}</th>
                    <th aria-label={t('admin.see')} />
                  </tr>
                </thead>
                <tbody>
                  {list.map((x) => (
                    <tr key={x.id}>
                      <td data-l={t('admin.col.shop')}>{x.name}</td>
                      <td data-l={t('clients.col.email')}>{x.email}</td>
                      <td data-l={t('clients.col.since')}>{formatDate(locale, x.createdAt)}</td>
                      <td data-l={t('admin.col.clients')}>{x.clients}</td>
                      <td data-l={t('admin.col.plan')}><span>{t(`admin.plan.${x.plan}`)} {x.requestedAt && <span className={s.chip}>{t('admin.wantsPro')}</span>}</span></td>
                      <td>
                        <div className={s.actions}>
                          <button className="btn" type="button" onClick={() => show(x)}>{t('admin.see')}</button>
                          <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => setPlan(x)}>{t(x.plan === 'pro' ? 'admin.setFree' : 'admin.setPro')}</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        )}

        {user?.admin && shop && (
          <section className={s.panel}>
            <h2>{t('admin.clientsOf', { shop: shop.name })}</h2>
            <div className={s.toolbar}>
              <button className="btn btn-secondary" type="button" onClick={() => show(null)}>{t('admin.allShops')}</button>
              <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('clients.search')} aria-label={t('clients.search')} />
              <button className="btn btn-secondary" type="button" disabled={shown.length === 0} onClick={() => clientsCsv(t, shown, shop.name)}>{t('clients.csv')}</button>
            </div>
            {!clients && !error && <p className="muted">{t('common.loading')}</p>}
            {clients && shown.length === 0 && <p className="muted">{t(clients.length ? 'clients.none' : 'clients.empty')}</p>}
            {shown.length > 0 && <ClientTable list={shown} />}
          </section>
        )}
      </div>
    </main>
  );
}
