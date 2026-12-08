'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { api } from '@/lib/client';
import type { Card } from '@/lib/types';
import { useT } from '@/components/I18nProvider';
import s from './dashboard.module.css';

export default function JoinLink({ businessId }: { businessId: string }) {
  const { t } = useT();
  const [url, setUrl] = useState(`/join/?id=${encodeURIComponent(businessId)}`);
  const [qr, setQr] = useState<string | null>(null);
  const [png, setPng] = useState<string | null>(null);
  const [card, setCard] = useState<Card | null>(null);
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const full = `${window.location.origin}/join/?id=${encodeURIComponent(businessId)}`;
    setUrl(full);
    let cancelled = false;
    Promise.all([
      QRCode.toString(full, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }),
      QRCode.toDataURL(full, { width: 1024, margin: 2, errorCorrectionLevel: 'M' }),
    ]).then(([svg, dataUrl]) => {
      if (cancelled) return;
      setQr(svg);
      setPng(dataUrl);
    }, () => undefined);
    // Logo and card name for the poster.
    api<Card>('/api/card').then((c) => { if (!cancelled) setCard(c); }, () => undefined);
    return () => {
      cancelled = true;
    };
  }, [businessId]);

  async function copy() {
    setFailed(false);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
      setFailed(true);
    }
  }

  /** Refetches the card first, so a logo changed in the editor a moment ago is on the poster. */
  async function print() {
    try {
      setCard(await api<Card>('/api/card'));
    } catch {
      /* print with what we have */
    }
    requestAnimationFrame(() => window.print());
  }

  return (
    <section className={`${s.section} ${s.panel}`} id="join">
      <h2>{t('dashboard.join.title')}</h2>
      <p className={s.sub} style={{ marginTop: 0 }}>{t('dashboard.join.intro')}</p>
      {qr && <div className={s.qr} role="img" aria-label={t('dashboard.join.qrAlt')} dangerouslySetInnerHTML={{ __html: qr }} />}
      <p className={s.link}>{url}</p>
      <div className={s.row}>
        <button className="btn btn-secondary" onClick={copy}>{t('dashboard.join.copy')}</button>
        {png && <a className="btn btn-secondary" href={png} download="biome-qr.png">{t('dashboard.join.download')}</a>}
        {qr && <button className="btn" onClick={() => void print()}>{t('dashboard.join.print')}</button>}
        {copied && <span className="success" role="status">{t('dashboard.join.copied')}</span>}
        {failed && <span className="error" role="alert">{t('dashboard.join.copyFailed')}</span>}
      </div>

      {qr && (
        <div className={`${s.poster} print-poster`} aria-hidden="true">
          {card?.logo && <img className={s.posterLogo} src={card.logo} alt="" />}
          <p className={s.posterName}>{card?.name}</p>
          <div className={s.posterQr} dangerouslySetInnerHTML={{ __html: qr }} />
          <p className={s.posterCta}>{t('dashboard.join.posterCta')}</p>
          <p className={s.posterSub}>{t('dashboard.join.posterSub')}</p>
        </div>
      )}
    </section>
  );
}
