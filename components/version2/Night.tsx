'use client';

import { useT } from '@/components/I18nProvider';

const LOOPS = [
  { k: 'l1', icon: <><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2M8.5 11h5M11 8.5v5" strokeLinecap="round" /></> },
  { k: 'l2', icon: <path d="M5 12.5 10 17.5 19.5 7M4 6h8M4 10h4" strokeLinecap="round" strokeLinejoin="round" /> },
  { k: 'l3', icon: <path d="M4 12h13m-5-6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" /> },
] as const;

/** The one dark section: Detect, Propose, Act. Connectors are SVG paths animated with CSS only (paused off-screen by Reveal). */
export function Night() {
  const { t } = useT();
  const guards = ['g1', 'g2', 'g3'] as const;
  return (
    <section className="v2-night" id="intelligence" aria-labelledby="v2-night-h">
      <div className="v2-night-in">
        <div className="v2-night-head" data-reveal>
          <span className="v2-night-eyebrow">{t('v2.night.eyebrow')}</span>
          <h2 id="v2-night-h">{t('v2.night.title1')} <span>{t('v2.night.title2')}</span></h2>
          <p>{t('v2.night.sub')}</p>
        </div>

        <ol className="v2-loops" aria-label={t('v2.night.aria')}>
          {LOOPS.map((l, i) => (
            <li key={l.k} className="v2-loop" style={{ ['--i' as string]: i }} data-reveal>
              <div className="v2-loop-top">
                <span className="v2-loop-n" aria-hidden="true">{i + 1}</span>
                <span className="v2-loop-ico"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">{l.icon}</svg></span>
              </div>
              <h3>{t(`v2.night.${l.k}`)}</h3>
              <p>{t(`v2.night.${l.k}b`)}</p>
              <div className="v2-loop-ex"><i aria-hidden="true" />{t(`v2.night.${l.k}x`)}</div>
              {i < LOOPS.length - 1 && (
                <svg className="v2-link" viewBox="0 0 80 24" preserveAspectRatio="none" aria-hidden="true">
                  <path className="v2-link-base" d="M2 12h76" />
                  <path className="v2-link-flow" d="M2 12h76" />
                  <path className="v2-link-head" d="M70 6l8 6-8 6" />
                </svg>
              )}
            </li>
          ))}
        </ol>

        <div className="v2-return" aria-hidden="true">
          <svg viewBox="0 0 1000 56" preserveAspectRatio="none">
            <path className="v2-return-base" d="M833 2v14c0 14-8 22-24 22H191c-16 0-24-8-24-22V2" />
            <path className="v2-return-flow" d="M833 2v14c0 14-8 22-24 22H191c-16 0-24-8-24-22V2" />
          </svg>
        </div>
        <p className="v2-loop-note" data-reveal>{t('v2.night.loop')}</p>

        <ul className="v2-guards" data-reveal>
          {guards.map((g) => (
            <li key={g}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
              {t(`v2.night.${g}`)}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
