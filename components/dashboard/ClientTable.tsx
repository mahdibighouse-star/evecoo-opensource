'use client';

import type { ReactNode } from 'react';
import { useT } from '@/components/I18nProvider';
import { downloadCsv } from '@/lib/csv';
import { formatDate, type T } from '@/lib/i18n';
import type { Client } from '@/lib/types';
import s from './dashboard.module.css';

export function filterClients(list: Client[], q: string): Client[] {
  const n = q.trim().toLowerCase();
  return n ? list.filter((c) => c.name.toLowerCase().includes(n) || (c.email ?? '').includes(n)) : list;
}

export function clientsCsv(t: T, list: Client[], shop?: string): void {
  downloadCsv(shop ? `${t('clients.csvFile')}-${shop}` : t('clients.csvFile'), [
    ['name', 'email', 'birthday', 'since', 'last', 'stamps', 'marketing'].map((k) => t(`clients.col.${k}`)),
    ...list.map((c) => [c.name, c.email, c.birthday, c.createdAt.slice(0, 10), c.lastVisit?.slice(0, 10) ?? '', c.stamps, t(c.canEmail ? 'clients.yes' : 'clients.no')]),
  ]);
}

/** `select` adds a leading checkbox cell, `actions` a trailing one (both only for the shop's own list). */
export default function ClientTable({ list, select, actions }: { list: Client[]; select?: (c: Client) => ReactNode; actions?: (c: Client) => ReactNode }) {
  const { t, locale } = useT();
  return (
    <table className={s.table}>
      <thead>
        <tr>
          {select && <th aria-label={t('clients.mail.send')} />}
          <th>{t('clients.col.name')}</th>
          <th>{t('clients.col.email')}</th>
          <th>{t('clients.col.since')}</th>
          <th>{t('clients.col.last')}</th>
          <th>{t('clients.col.stamps')}</th>
          {actions && <th aria-label={t('clients.edit')} />}
        </tr>
      </thead>
      <tbody>
        {list.map((c) => (
          <tr key={c.id}>
            {select && <td>{select(c)}</td>}
            <td data-l={t('clients.col.name')}>{c.name}</td>
            <td data-l={t('clients.col.email')}>
              <span>
                {c.email ?? <span className="muted">{t('clients.noEmail')}</span>}
                {c.email && !c.canEmail && <small>{t(c.optedOut ? 'clients.optedOut' : 'clients.noConsent')}</small>}
              </span>
            </td>
            <td data-l={t('clients.col.since')}>{formatDate(locale, c.createdAt)}</td>
            <td data-l={t('clients.col.last')}>{c.lastVisit ? formatDate(locale, c.lastVisit) : t('clients.never')}</td>
            <td data-l={t('clients.col.stamps')}>{c.stamps}</td>
            {actions && <td><div className={s.actions}>{actions(c)}</div></td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
