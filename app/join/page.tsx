'use client';

import { useEffect, useState, type FormEvent } from 'react';
import StampCard from '@/components/StampCard';
import { LocaleSwitcher } from '@/components/LocaleSwitcher';
import { useT } from '@/components/I18nProvider';
import { api, ApiClientError } from '@/lib/client';
import { useRouteId } from '@/lib/route-id';
import type { PublicCard } from '@/lib/types';
import { stampLook } from '@/lib/card-look';
import { MAIN_SITE } from '@/components/landing/site';
import s from './join.module.css';

export default function JoinPage() {
  const businessId = useRouteId('join');
  const { t } = useT();
  const [card, setCard] = useState<PublicCard | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [marketing, setMarketing] = useState(false);
  const [birthday, setBirthday] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (businessId === null) return;
    if (!businessId) {
      setLoadError(t('join.notFound'));
      setLoading(false);
      return;
    }
    let cancelled = false;
    api<PublicCard>(`/api/public/card/${encodeURIComponent(businessId)}`)
      .then((c) => !cancelled && setCard(c))
      .catch((e) => {
        if (cancelled) return;
        setLoadError(e instanceof ApiClientError && e.status === 404 ? t('join.notFound') : e instanceof ApiClientError && e.code === 'network' ? t(e.message) : t('errors.internal'));
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [businessId]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ customerId: string; passUrl: string }>('/api/customers', {
        body: { businessId, name, email, marketing, ...(birthday ? { birthday } : {}) },
      });
      window.location.assign(r.passUrl);
    } catch (err) {
      if (err instanceof ApiClientError) setError(err.code === 'network' ? t(err.message) : err.message);
      else setError(t('errors.internal'));
      setBusy(false);
    }
  }

  if (loading) return <main className={s.page}><p className={s.note}>{t('common.loading')}</p></main>;
  if (loadError || !card) return <main className={s.page}><p className={s.err} role="alert">{loadError ?? t('join.notFound')}</p></main>;

  return (
    <main className={s.page}>
      <div className="locale-dock"><LocaleSwitcher /></div>
      <div className={s.col}>
        <h1 className={s.title}>{t('join.title', { business: card.businessName })}</h1>
        <p className={s.sub}>{t('join.subtitle')}</p>
        <StampCard
          businessName={card.businessName}
          cardName={card.name}
          reward={card.reward}
          stampsRequired={card.stampsRequired}
          stamps={0}
          color={card.color}
          rewardLabel={t('card.rewardLabel', { reward: card.reward })}
          progressLabel={t('card.progress', { stamps: 0, total: card.stampsRequired })}
          logo={card.logo}
          {...stampLook(card)}
        />
        <form className={s.form} onSubmit={onSubmit}>
          <label className={s.label} htmlFor="name">{t('join.field.name')}</label>
          <input id="name" className={s.input} required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          <label className={s.label} htmlFor="email">{t('join.field.email')}</label>
          <input id="email" className={s.input} type="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" aria-describedby="email-hint" />
          <span className={s.hint} id="email-hint">{t('join.field.emailHint', { business: card.businessName })} <a href={`${MAIN_SITE}/polituque`} target="_blank" rel="noopener">{t('join.privacy')}</a></span>
          <label className={s.check}>
            <input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} />
            <span>{t('join.field.marketing', { business: card.businessName })}</span>
          </label>
          <label className={s.label} htmlFor="birthday">{t('join.field.birthday')}</label>
          <input id="birthday" className={s.input} type="date" value={birthday} onChange={(e) => setBirthday(e.target.value)} autoComplete="bday" />
          <span className={s.hint}>{t('join.field.birthdayHint')}</span>
          {error && <p className={s.err} role="alert">{error}</p>}
          <button className={s.submit} type="submit" disabled={busy}>{busy ? t('join.submitting') : t('join.submit')}</button>
        </form>
      </div>
    </main>
  );
}
