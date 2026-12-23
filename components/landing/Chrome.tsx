'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { useT } from '@/components/I18nProvider';
import { Wordmark } from './Logo';
import { Icon } from './Icon';
import { LocaleSwitcher } from '@/components/LocaleSwitcher';

const LINKS = [
  ['features', '#features'],
  ['benefits', '#benefits'],
  ['dashboard', '#dashboard'],
  ['service', '#service'],
  ['pricing', '#pricing'],
  ['faq', '#faq'],
  ['support', 'support'],
] as const;

type NavLink = readonly [key: string, href: string];

/** `links` (optional) replaces the landing anchors with the given [nav key, href] pairs, used as is (page-local anchors). `badge` sits next to the wordmark. */
export function SiteNav({ announce = true, links, badge }: { announce?: boolean; links?: readonly NavLink[]; badge?: ReactNode }) {
  const { t } = useT();
  const items: readonly NavLink[] = links ?? LINKS.map(([k, h]) => [k, `/${h}`] as const);
  return (
    <>
      {announce && (
        <div className="announce">
          <span className="laurel" aria-hidden="true"><Icon name="eco" size={18} fill /></span>
          <span>{t('landing.announce')}</span>
          <span className="laurel flip" aria-hidden="true"><Icon name="eco" size={18} fill /></span>
        </div>
      )}
      <header className="site-nav">
        <div className="site-nav-in">
          <Wordmark name={t('common.appName')} />
          {badge}
          <nav className="nav-links" aria-label={t('nav.primary')}>
            {items.map(([k, href]) => (
              <a key={k} href={href}>{t(`nav.${k}`)}</a>
            ))}
          </nav>
          <LocaleSwitcher className="nav-locale" />
          <div className="nav-cta">
            <Link href="/login" className="nav-login">{t('nav.login')}</Link>
            <Link href="/signup" className="btn btn-sm">{t('nav.start')}</Link>
          </div>
          <details className="nav-menu">
            <summary aria-label={t('nav.menu')}><Icon name="menu" size={26} /></summary>
            <div className="nav-sheet">
              {items.map(([k, href]) => (
                <a key={k} href={href}>{t(`nav.${k}`)}</a>
              ))}
              <Link href="/login">{t('nav.login')}</Link>
              <Link href="/signup" className="btn">{t('nav.start')}</Link>
            </div>
          </details>
        </div>
      </header>
    </>
  );
}

export function SiteFooter({ tagline }: { tagline?: string }) {
  const { t } = useT();
  const cols: [string, [string, string][]][] = [
    ['product', [['how', '/#how'], ['pricing', '/#pricing'], ['faq', '/#faq']]],
    ['resources', [['benefits', '/#benefits'], ['features', '/#features'], ['compare', '/#service'], ['industries', '/#benefits'], ['blog', '/']]],
    ['legal', [['privacy', 'https://bighousepromo.com/politique-de-confidentialite/'], ['terms', 'https://bighousepromo.com/conditions'], ['imprint', '/contact'], ['support', '/support'], ['contact', '/contact'], ['security', '/security']]],
  ];
  return (
    <footer className="site-footer" id="support">
      <div className="footer-in">
        <div className="footer-grid">
          <div className="footer-brand">
            <Wordmark name={t('common.appName')} light />
            <p>{t('footer.about')}</p>
          </div>
          {cols.map(([title, items]) => (
            <div key={title}>
              <h3>{t(`footer.${title}`)}</h3>
              <ul>
                {items.map(([k, href]) => (
                  <li key={k}><Link href={href}>{t(`footer.${k}`)}</Link></li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        {tagline && <p className="footer-tag">{tagline}</p>}
        <div className="footer-bottom">
          <span>{t('footer.copy')}</span>
          <span className="footer-contact">
            <a href="mailto:contact@bighousepromo.com">{t('footer.mail')}</a>
            <a href="https://bighousepromo.com" target="_blank" rel="noopener">{t('footer.mainSite')}</a>
            <Link href="/login">{t('footer.login')}</Link>
          </span>
        </div>
      </div>
    </footer>
  );
}
