import type { Metadata } from 'next';
import { getMessages } from '@/lib/i18n-build';
import { translate, DEFAULT_LOCALE } from '@/lib/i18n';
import { Version2Page } from '@/components/version2/Version2Page';

const fr = getMessages(DEFAULT_LOCALE);

export const metadata: Metadata = {
  title: translate(fr, DEFAULT_LOCALE, 'v2.meta.title'),
  description: translate(fr, DEFAULT_LOCALE, 'v2.meta.desc'),
  // An alternative landing page under review: keep it out of search results next to the real one.
  robots: { index: false, follow: true },
};

export default function Version2() {
  return <Version2Page />;
}
