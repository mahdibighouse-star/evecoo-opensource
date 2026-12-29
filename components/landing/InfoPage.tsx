'use client';

import Link from 'next/link';
import { useT } from '@/components/I18nProvider';
import { SiteNav, SiteFooter } from './Chrome';
import { MAIN_SITE } from './site';
import '@/app/landing.css';

export { MAIN_SITE };

/** Support / contact / security: title, intro, `sections` numbered blocks from info.<page>.sN.*, then the operator card. */
export function InfoPage({ page, sections, extra }: { page: 'support' | 'contact' | 'security'; sections: number; extra?: React.ReactNode }) {
  const { t } = useT();
  return (
    <div className="landing">
      <SiteNav announce={false} />
      <main className="info-page">
        <h1>{t(`info.${page}.title`)}</h1>
        <p className="info-intro">{t(`info.${page}.intro`)}</p>
        {Array.from({ length: sections }, (_, i) => (
          <section key={i} className="info-block">
            <h2>{t(`info.${page}.s${i + 1}.title`)}</h2>
            <p>{t(`info.${page}.s${i + 1}.body`)}</p>
          </section>
        ))}
        {extra}
        <aside className="info-operator">
          <h2>{t('info.operatorTitle')}</h2>
          <p>{t('info.operator')}</p>
          <p>{t('info.tradeName')}</p>
          <p>{t('info.address')}</p>
          <p><a href="mailto:contact@bighousepromo.com">{t('footer.mail')}</a></p>
          <ul>
            <li><a href={MAIN_SITE} target="_blank" rel="noopener">{t('info.mainSite')}</a></li>
            <li><a href={`${MAIN_SITE}/conditions`} target="_blank" rel="noopener">{t('info.terms')}</a></li>
            <li><a href={`${MAIN_SITE}/polituque`} target="_blank" rel="noopener">{t('info.privacy')}</a></li>
            <li><a href={`${MAIN_SITE}/refund`} target="_blank" rel="noopener">{t('info.refund')}</a></li>
            {page !== 'support' && <li><Link href="/support">{t('footer.support')}</Link></li>}
            {page !== 'contact' && <li><Link href="/contact">{t('footer.contact')}</Link></li>}
            {page !== 'security' && <li><Link href="/security">{t('footer.security')}</Link></li>}
          </ul>
        </aside>
      </main>
      <SiteFooter />
    </div>
  );
}
