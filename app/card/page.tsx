'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { WalletPass } from '@/components/landing/WalletPass';
import { inkOn } from '@/components/landing/passmath';
import type { PassLike } from '@/components/landing/passes';
import s from './card.module.css';
import { LocaleSwitcher } from '@/components/LocaleSwitcher';
import { useT } from '@/components/I18nProvider';
import { formatDate } from '@/lib/i18n';
import { useRouteId } from '@/lib/route-id';
import { api, ApiClientError } from '@/lib/client';
import type { CustomerMessage } from '@/lib/types';
import { stampLook } from '@/lib/card-look';

type View = {
  customerName: string;
  businessName: string;
  cardName: string;
  reward: string;
  stamps: number;
  stampsRequired: number;
  color: string;
  redeemable: boolean;
  icon: string | null;
  logo: string | null;
  stampImage: string | null;
  wallpaper: string | null;
  wallpaperImage: string | null;
};

export default function CardPage() {
  const id = useRouteId('card');
  const { locale, t } = useT();
  const [view, setView] = useState<View | null>(null);
  const [messages, setMessages] = useState<CustomerMessage[]>([]);
  const [qr, setQr] = useState<string | undefined>(undefined);
  const [state, setState] = useState<'loading' | 'ok' | 'notFound' | 'network'>('loading');

  useEffect(() => {
    if (id === null) return;
    if (!id) {
      setState('notFound');
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const v = await api<View>(`/api/pass/${encodeURIComponent(id)}/google`);
        if (cancelled) return;
        let msgs: CustomerMessage[] = [];
        try {
          msgs = await api<CustomerMessage[]>(`/api/customers/${encodeURIComponent(id)}/messages`);
          if (!Array.isArray(msgs)) msgs = [];
        } catch {
          msgs = [];
        }
        const svg = await QRCode.toString(id, { type: 'svg', margin: 1 });
        if (cancelled) return;
        setView(v);
        setMessages(msgs);
        setQr(svg);
        setState('ok');
      } catch (e) {
        if (cancelled) return;
        setState(e instanceof ApiClientError && e.status === 404 ? 'notFound' : 'network');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (state === 'loading') return <main className={s.page}><p className={s.empty}>{t('common.loading')}</p></main>;
  if (state === 'network') return <main className={s.page}><p className={s.empty} role="alert">{t('errors.network')}</p></main>;
  if (state === 'notFound' || !view || !id) return <main className={s.page}><p className={s.empty} role="alert">{t('errors.notFound')}</p></main>;

  const ink = inkOn(view.color);
  const pass: PassLike = { slug: 'custom', name: view.businessName, holder: view.customerName, bg: view.color, fg: ink, label: ink, ...stampLook(view), logo: view.logo, stampsRequired: view.stampsRequired, current: view.stamps };

  const apple = (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.4 12.7c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.15-2.8.85-3.5.85-.75 0-1.85-.83-3.05-.8-1.55.02-3 .92-3.8 2.3-1.65 2.85-.42 7.05 1.15 9.35.8 1.1 1.7 2.35 2.9 2.3 1.15-.05 1.6-.75 3-.75s1.8.75 3.05.72c1.25-.02 2.05-1.1 2.8-2.25.9-1.3 1.25-2.55 1.28-2.62-.03-.02-2.45-.93-2.45-3.7zM14.2 5.9c.65-.8 1.1-1.85.97-2.9-.93.04-2.07.62-2.74 1.4-.6.68-1.12 1.8-.98 2.8 1.04.08 2.1-.53 2.75-1.3z" /></svg>
  );
  const google = (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.6a4.8 4.8 0 01-2.1 3.1v2.6h3.4c2-1.8 3.1-4.5 3.1-7.5z" /><path fill="#34A853" d="M12 22.5c2.8 0 5.2-.9 6.9-2.5l-3.4-2.6c-.9.6-2.1 1-3.5 1-2.7 0-5-1.8-5.8-4.3H2.7v2.7A10.5 10.5 0 0012 22.5z" /><path fill="#FBBC05" d="M6.2 14.1a6.3 6.3 0 010-4.2V7.2H2.7a10.5 10.5 0 000 9.6z" /><path fill="#EA4335" d="M12 5.6c1.5 0 2.9.5 4 1.6l3-3A10.5 10.5 0 002.7 7.2l3.5 2.7C7 7.4 9.3 5.6 12 5.6z" /></svg>
  );

  return (
    <main className={s.page}>
      <div className="locale-dock"><LocaleSwitcher /></div>
      <div className={s.col}>
        <h1 className={s.greet}>{t('cardPage.greeting', { name: view.customerName })}</h1>
        <p className={s.tag}>{t('cardPage.tagline')}</p>
        <WalletPass
          pass={pass}
          filled={view.stamps}
          required={view.stampsRequired}
          holder={view.customerName}
          reward={view.reward}
          rich
          tier={false}
          streak={false}
          chips={false}
          cardId={id}
          qrSvg={qr}
          qrAlt={t('cardPage.qr.alt')}
          qrHint={t('cardPage.qr.hint')}
          back={{ address: null, hours: null, expires: null }}
          ariaLabel={t('card.progress', { stamps: Math.min(view.stamps, view.stampsRequired), total: view.stampsRequired })}
        />
        <p className={s.flipHint}>{t('wallet.flipHint')}</p>
        {view.redeemable && <span className={s.ready}>{t('card.redeemable')}</span>}

        <div className={s.wallet}>
          <p className={s.wtitle}>{t('cardPage.wallet.title')}</p>
          <a className={`${s.wbtn} ${s.apple}`} href={`/api/pass/${encodeURIComponent(id)}/apple`}>{apple}{t('cardPage.wallet.apple')}</a>
          <a className={`${s.wbtn} ${s.google}`} href={`/api/index.php/pass/${encodeURIComponent(id)}/google/save`}>{google}{t('cardPage.wallet.google')}</a>
        </div>

        <section className={s.msgs}>
          <h2>{t('cardPage.messages.title', { business: view.businessName })}</h2>
          {messages.length === 0 ? (
            <p className={s.empty}>{t('cardPage.messages.empty')}</p>
          ) : (
            messages.map((m) => (
              <article className={s.msg} key={m.id}>
                <h3>{m.title}</h3>
                <time>{formatDate(locale, m.createdAt)}</time>
                <p>{m.body}</p>
              </article>
            ))
          )}
        </section>
      </div>
    </main>
  );
}
