import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Hanken_Grotesk } from 'next/font/google';
import './globals.css';
import { availableLocales, getMessages } from '@/lib/i18n-build';
import { translate, DEFAULT_LOCALE } from '@/lib/i18n';
import { I18nProvider } from '@/components/I18nProvider';
import { variantScript, variantCss } from '@/components/landing/variant-prepaint';

const hanken = Hanken_Grotesk({ subsets: ['latin'], weight: ['300', '400', '500', '600', '700'], variable: '--font-hanken', display: 'swap' });

// French is the build-time default: the statically exported HTML is French.
const fr = getMessages(DEFAULT_LOCALE);

export const metadata: Metadata = {
  title: `${translate(fr, DEFAULT_LOCALE, 'common.appName')} – ${translate(fr, DEFAULT_LOCALE, 'common.tagline')}`,
  description: `${translate(fr, DEFAULT_LOCALE, 'landing.hero.sub1')} ${translate(fr, DEFAULT_LOCALE, 'landing.hero.sub2')}`,
};

// Runs before first paint: a stored non-default choice flips <html lang> and hides the body until the catalog is applied.
const localeScript = `(function(){try{var d=document.documentElement,m=document.cookie.match(/(?:^|;\\s*)locale=([^;]*)/),l=m?decodeURIComponent(m[1]):null;if(!l){try{l=localStorage.getItem('locale')}catch(e){}}if(l&&l!=='${DEFAULT_LOCALE}'&&/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/i.test(l)){d.lang=l;d.classList.add('i18n-pending');setTimeout(function(){d.classList.remove('i18n-pending')},3000)}}catch(e){}})()`;

export default function RootLayout({ children }: { children: ReactNode }) {
  const locales = availableLocales();
  return (
    <html lang={DEFAULT_LOCALE} className={hanken.variable} suppressHydrationWarning>
      <head>
        {/* Variants (docs/VARIANTS.md): data-<section> is set before first paint so ?how=b or ?all=b never flashes variant A. */}
        <style dangerouslySetInnerHTML={{ __html: variantCss() }} />
        <script dangerouslySetInnerHTML={{ __html: variantScript() }} />
        <script dangerouslySetInnerHTML={{ __html: localeScript }} />
      </head>
      <body>
        <I18nProvider locales={locales} messages={fr}>
          {children}
        </I18nProvider>
      </body>
    </html>
  );
}
