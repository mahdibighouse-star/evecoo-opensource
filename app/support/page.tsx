'use client';

import Link from 'next/link';
import { useT } from '@/components/I18nProvider';
import { InfoPage } from '@/components/landing/InfoPage';

export default function SupportPage() {
  const { t } = useT();
  return <InfoPage page="support" sections={3} extra={<p><Link href="/forgot" className="btn">{t('info.support.s3.title')}</Link></p>} />;
}
