'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { api } from '@/lib/client';
import type { Client, PlanInfo } from '@/lib/types';
import { useT } from '@/components/I18nProvider';
import ClientTable, { clientsCsv, filterClients } from './ClientTable';
import { errorText } from './errorText';
import s from './dashboard.module.css';

const BATCH = 50; // Clients::MAX_RECIPIENTS
const NAME_TAG = '{name}';
type Open = { kind: 'edit' | 'remove'; client: Client } | { kind: 'mail'; ids: string[] } | null;

export default function Clients({ ownerEmail }: { ownerEmail: string }) {
  const { t } = useT();
  const [plan, setPlan] = useState<PlanInfo | null>(null);
  const [list, setList] = useState<Client[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<Open>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const p = await api<PlanInfo>('/api/plan');
      setPlan(p);
      if (p.plan === 'pro') setList(await api<Client[]>('/api/clients'));
    } catch (e) {
      setError(errorText(t, e));
    }
  }, [t]);
  useEffect(() => void load(), [load]);

  /** Runs one change, then reloads the list and shows its result. */
  async function act(fn: () => Promise<string | null>) {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const msg = await fn();
      await load();
      setDone(msg);
      setOpen(null);
    } catch (e) {
      setError(errorText(t, e));
    } finally {
      setBusy(false);
    }
  }

  const upgrade = () => act(async () => {
    await api<PlanInfo>('/api/plan/request', { method: 'POST' });
    return null;
  });

  async function sendMail(ids: string[], subject: string, body: string) {
    setBusy(true);
    setError(null);
    setDone(null);
    let sent = 0;
    let handled = 0;
    let missed = 0;
    try {
      for (; handled < ids.length; handled += BATCH) {
        const r = await api<{ sent: number; skipped: number; failed: number }>('/api/clients/email', { body: { ids: ids.slice(handled, handled + BATCH), subject, body } });
        sent += r.sent;
        missed += r.skipped + r.failed;
      }
      setPicked(new Set());
      setOpen(null);
    } catch (e) {
      setError(errorText(t, e));
      // Keep only those not reached yet, so pressing Send again does not write twice to the others.
      const rest = ids.slice(handled);
      setPicked(new Set(rest));
      setOpen({ kind: 'mail', ids: rest });
    }
    if (handled > 0) setDone([t('clients.mail.sent', { count: sent }), missed > 0 && t('clients.mail.notSent', { count: missed })].filter(Boolean).join(' '));
    setBusy(false);
  }

  const shown = list ? filterClients(list, q) : [];
  const mailable = shown.filter((c) => c.canEmail);
  const allPicked = mailable.length > 0 && mailable.every((c) => picked.has(c.id));
  const toggle = (ids: string[], on: boolean) => setPicked((p) => {
    const n = new Set(p);
    ids.forEach((id) => (on ? n.add(id) : n.delete(id)));
    return n;
  });

  return (
    <section className={`${s.section} ${s.panel}`} id="clients" aria-labelledby="clients-title">
      <h2 id="clients-title">{t('clients.title')} <span className={s.chip}>{t('clients.pro')}</span></h2>
      {!plan && !error && <p className="muted">{t('common.loading')}</p>}

      {plan?.plan === 'free' && (
        <div className={s.lockBox}>
          <h3>{t('clients.locked.title')}</h3>
          <p>{t('clients.locked.body')}</p>
          {plan.clients > 0 && <p><strong>{t('clients.locked.count', { count: plan.clients })}</strong></p>}
          {plan.requestedAt
            ? <p className="success" role="status">{t('clients.locked.requested')}</p>
            : <button className="btn" type="button" disabled={busy} onClick={upgrade}>{t('clients.locked.cta')}</button>}
        </div>
      )}

      {list && list.length === 0 && <p className="muted">{t('clients.empty')}</p>}
      {list && list.length > 0 && (
        <>
          <div className={s.toolbar}>
            <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('clients.search')} aria-label={t('clients.search')} />
            <button className="btn" type="button" disabled={picked.size === 0} onClick={() => setOpen({ kind: 'mail', ids: [...picked] })}>
              {t('clients.write')}{picked.size > 0 && ` (${picked.size})`}
            </button>
            <button className="btn btn-secondary" type="button" onClick={() => clientsCsv(t, shown)}>{t('clients.csv')}</button>
          </div>

          {open?.kind === 'mail' && <MailForm key="mail" count={open.ids.length} ownerEmail={ownerEmail} busy={busy} onCancel={() => setOpen(null)} onSend={(a, b) => sendMail(open.ids, a, b)} />}
          {open?.kind === 'edit' && (
            <EditForm key={open.client.id} client={open.client} busy={busy} onCancel={() => setOpen(null)}
              onSave={(body) => act(async () => {
                await api('/api/clients/' + encodeURIComponent(open.client.id), { method: 'PUT', body });
                if (!body.marketing || !body.email) toggle([open.client.id], false);
                return t('clients.saved');
              })} />
          )}
          {open?.kind === 'remove' && (
            <div className={`${s.confirmBox} ${s.subPanel}`} role="alertdialog" aria-labelledby="rm-title" aria-describedby="rm-body" ref={reveal}>
              <strong id="rm-title">{t('clients.removeTitle', { name: open.client.name })}</strong>
              <p id="rm-body">{t('clients.removeBody')}</p>
              <div className={s.row}>
                <button className="btn btn-danger" type="button" disabled={busy} onClick={() => act(async () => {
                  await api('/api/clients/' + encodeURIComponent(open.client.id), { method: 'DELETE' });
                  toggle([open.client.id], false);
                  return t('clients.removed');
                })}>{t('clients.remove')}</button>
                <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => setOpen(null)}>{t('common.cancel')}</button>
              </div>
            </div>
          )}
        </>
      )}
      {done && <p className="success" role="status">{done}</p>}
      {error && <p><span className="error" role="alert">{error}</span> {!list && <button className="btn btn-secondary" type="button" onClick={load}>{t('common.retry')}</button>}</p>}

      {list && list.length > 0 && (
        <>
          <p className="muted">{t('clients.count', { count: shown.length })}</p>
          {mailable.length > 0 && (
            <label className={s.checkRow}>
              <input type="checkbox" checked={allPicked} onChange={(e) => toggle(mailable.map((c) => c.id), e.target.checked)} />
              {t('clients.selectAll')}
            </label>
          )}
          {shown.length === 0 ? <p className="muted">{t('clients.none')}</p> : (
            <ClientTable
              list={shown}
              select={(c) => <input type="checkbox" disabled={!c.canEmail} checked={picked.has(c.id)} onChange={(e) => toggle([c.id], e.target.checked)} aria-label={t('clients.select', { name: c.name })} />}
              actions={(c) => (
                <>
                  <button className="btn btn-secondary" type="button" onClick={() => setOpen({ kind: 'edit', client: c })}>{t('clients.edit')}</button>
                  <button className="btn btn-secondary" type="button" onClick={() => setOpen({ kind: 'remove', client: c })}>{t('clients.remove')}</button>
                </>
              )}
            />
          )}
        </>
      )}
    </section>
  );
}

/** The forms open above a possibly long table: bring them into view and move focus there. */
function reveal(el: HTMLElement | null) {
  el?.scrollIntoView({ block: 'nearest' });
  el?.querySelector<HTMLElement>('input, button')?.focus({ preventScroll: true });
}

function EditForm({ client, busy, onSave, onCancel }: { client: Client; busy: boolean; onSave: (b: { name: string; email: string | null; birthday: string | null; marketing: boolean }) => void; onCancel: () => void }) {
  const { t } = useT();
  const [name, setName] = useState(client.name);
  const [email, setEmail] = useState(client.email ?? '');
  const [birthday, setBirthday] = useState(client.birthday ?? '');
  const [marketing, setMarketing] = useState(client.canEmail);
  const same = email.trim().toLowerCase() === (client.email ?? '');
  const blocked = !email.trim() || (client.optedOut && same);
  function submit(e: FormEvent) {
    e.preventDefault();
    onSave({ name, email: email.trim() || null, birthday: birthday || null, marketing: marketing && !blocked });
  }
  return (
    <form className={s.subPanel} onSubmit={submit} ref={reveal}>
      <h3>{t('clients.editTitle', { name: client.name })}</h3>
      <div className="field">
        <label className="label" htmlFor="cl-name">{t('clients.col.name')}</label>
        <input id="cl-name" className="input" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="field">
        <label className="label" htmlFor="cl-email">{t('clients.col.email')}</label>
        {/* Consent was given for the old address, so a new one starts without it. */}
        <input id="cl-email" className="input" type="email" maxLength={254} value={email} onChange={(e) => { setEmail(e.target.value); setMarketing(false); }} />
      </div>
      <div className="field">
        <label className="label" htmlFor="cl-bd">{t('clients.col.birthday')}</label>
        <input id="cl-bd" className="input" type="date" value={birthday} onChange={(e) => setBirthday(e.target.value)} />
      </div>
      <label className={s.checkRow}>
        <input type="checkbox" disabled={blocked} checked={marketing && !blocked} onChange={(e) => setMarketing(e.target.checked)} />
        {t('clients.consent')}
      </label>
      <div className={s.row}>
        <button className="btn" type="submit" disabled={busy}>{t('clients.save')}</button>
        <button className="btn btn-secondary" type="button" disabled={busy} onClick={onCancel}>{t('common.cancel')}</button>
      </div>
    </form>
  );
}

function MailForm({ count, ownerEmail, busy, onSend, onCancel }: { count: number; ownerEmail: string; busy: boolean; onSend: (subject: string, body: string) => void; onCancel: () => void }) {
  const { t } = useT();
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const area = useRef<HTMLTextAreaElement>(null);
  function insert() {
    const a = area.current;
    const [from, to] = a ? [a.selectionStart, a.selectionEnd] : [body.length, body.length];
    setBody(body.slice(0, from) + NAME_TAG + body.slice(to));
    a?.focus();
  }
  return (
    <form className={s.subPanel} ref={reveal} onSubmit={(e) => { e.preventDefault(); onSend(subject, body); }}>
      <h3>{t('clients.mail.title', { count })}</h3>
      <div className="field">
        <label className="label" htmlFor="ml-subject">{t('clients.mail.subject')}</label>
        <input id="ml-subject" className="input" required maxLength={120} value={subject} onChange={(e) => setSubject(e.target.value)} />
      </div>
      <div className="field">
        <label className="label" htmlFor="ml-body">{t('clients.mail.body')}</label>
        <textarea id="ml-body" ref={area} className={`input ${s.textarea}`} required maxLength={3000} value={body} onChange={(e) => setBody(e.target.value)} aria-describedby="ml-hint" />
        <p className={s.hint} id="ml-hint">{t('clients.mail.hint', { tag: NAME_TAG, email: ownerEmail })}</p>
      </div>
      <div className={s.row}>
        <button className="btn" type="submit" disabled={busy}>{t(busy ? 'clients.mail.sending' : 'clients.mail.send')}</button>
        <button className="btn btn-secondary" type="button" onClick={insert}>{t('clients.mail.insert')}</button>
        <button className="btn btn-secondary" type="button" disabled={busy} onClick={onCancel}>{t('common.cancel')}</button>
      </div>
    </form>
  );
}
