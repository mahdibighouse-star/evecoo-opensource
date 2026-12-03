'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useT } from '@/components/I18nProvider';
import { SiteNav, SiteFooter } from '@/components/landing/Chrome';
import { Reveal } from '@/components/landing/Reveal';
import { Icon } from '@/components/landing/Icon';
import { PricingB } from '@/components/landing/pricb/PricingB';
import { FaqB } from '@/components/landing/faqb/FaqB';
import '@/app/landing.css';
import './version2.css';
import { AskHero } from './AskHero';
import { Pilot } from './Pilot';
import { InsightDash } from './InsightDash';
import { Night } from './Night';

const NAV = [['pilot', '#pilot'], ['dashboard', '#dashboard'], ['intelligence', '#intelligence'], ['pricing', '#pricing'], ['faq', '#faq']] as const;

function Proof() {
  const { t } = useT();
  return (
    <section className="v2-proof" aria-labelledby="v2-proof-h">
      <div className="v2-proof-in">
        <div className="v2-proof-copy">
          <h2 id="v2-proof-h">{t('v2.proof.title')}</h2>
          <p>{t('v2.proof.sub')}</p>
        </div>
        <ul className="v2-slots">
          {[0, 1, 2].map((i) => (
            <li key={i}>
              <Link href="/signup/" className="v2-slot">
                <span className="v2-slot-plus" aria-hidden="true">+</span>
                <span>{t('v2.proof.slot')}</span>
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/signup/" className="v2-proof-cta">{t('v2.proof.cta')} <Icon name="arrow_forward" size={16} /></Link>
      </div>
    </section>
  );
}

export function Version2Page() {
  const { t } = useT();
  useEffect(() => { document.title = t('v2.meta.title'); }, [t]);
  return (
    <div className="landing v2">
      <SiteNav announce={false} links={NAV} badge={<span className="v2-nav-badge">{t('v2.badge')}</span>} />
      <main>
        <AskHero />
        <Proof />
        <Pilot />
        <InsightDash />
        <Night />
        <PricingB />
        <FaqB />
        <section className="final">
          <h2>{t('v2.final.title')}</h2>
          <p>{t('v2.final.sub')}</p>
          <Link href="/signup/" className="btn btn-xl btn-glow">{t('landing.cta.create')} <Icon name="arrow_forward" size={22} /></Link>
        </section>
      </main>
      <SiteFooter tagline={t('v2.footer.tag')} />
      <Reveal />
    </div>
  );
}
