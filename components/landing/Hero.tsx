'use client';

import { useT } from '@/components/I18nProvider';
import { AskHero } from '@/components/version2/AskHero';
import '@/components/version2/version2.css';
import { HeroFlow } from './hero/HeroFlow';

/** Version 2 title and text, then the guest-flow animation, then the "describe your shop" form with its examples. */
export function Hero() {
  const { t } = useT();
  return (
    <div className="v2 hero-ask">
      <AskHero>
        <HeroFlow
          copy={{
            once: t('landing.hero.once'),
            regulars: t('landing.hero.regulars'),
            label: t('landing.hero.flowLabel'),
            left: [t('landing.hero.walkin'), t('landing.hero.firstVisit'), t('landing.hero.oneTimeChip')],
            right: [t('landing.hero.newreg'), t('landing.hero.back'), t('landing.hero.plusStamp')],
          }}
        />
      </AskHero>
    </div>
  );
}
