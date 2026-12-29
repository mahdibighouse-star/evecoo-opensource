'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signOut, useSession } from '@/lib/client';
import { LocaleSwitcher } from '@/components/LocaleSwitcher';
import { useT } from '@/components/I18nProvider';
import Stats from '@/components/dashboard/Stats';
import CardEditor from '@/components/dashboard/CardEditor';
import Messages from '@/components/dashboard/Messages';
import Clients from '@/components/dashboard/Clients';
import StaffManager from '@/components/dashboard/StaffManager';
import ConnectKeys from '@/components/dashboard/ConnectKeys';
import JoinLink from '@/components/dashboard/JoinLink';
import PosterPanel from '@/components/dashboard/PosterPanel';
import Settings from '@/components/dashboard/Settings';
import Icon from '@/components/dashboard/icons';
import s from '@/components/dashboard/dashboard.module.css';

const NAV = ['overview', 'clients', 'card', 'messages', 'team', 'join', 'poster', 'connect', 'settings'] as const;
const ICON: Record<(typeof NAV)[number], string> = { overview: 'overview', clients: 'clients', card: 'card', messages: 'messages', team: 'team', join: 'link', poster: 'qr', connect: 'link', settings: 'settings' };

export default function DashboardPage() {
  const { t } = useT();
  const router = useRouter();
  const { user: session, loading } = useSession('owner');
  const [shopName, setShopName] = useState<string | null>(null); // renamed in the card editor
  const user = session && { ...session, businessName: shopName ?? session.businessName };

  const [leaving, setLeaving] = useState(false);
  async function logout() {
    setLeaving(true);
    await signOut();
    router.replace('/login/');
  }

  return (
    <div className={s.shell}>
      <aside className={s.side}>
        <div className={s.sideTop}>
          <span className={s.wordmark}>
            <span className={s.mark} aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            </span>
            {t('common.appName').toUpperCase()}
          </span>
          <LocaleSwitcher />
          <button className={`${s.navLink} ${s.logoutTop}`} onClick={logout} disabled={leaving} aria-label={t('common.logout')}><Icon name="logout" /></button>
        </div>
        <nav className={s.nav} aria-label={t('dashboard.title')}>
          {NAV.map((k, i) => (
            <a key={k} href={`#${k}`} className={`${s.navLink} ${i === 0 ? s.navActive : ''}`}>
              <Icon name={ICON[k]} />
              {t(`dashboard.nav.${k}`)}
            </a>
          ))}
        </nav>
        <div className={s.spacer} />
        <div className={s.sideFoot}>
          {user && <p style={{ margin: '0 0 12px' }}>{user.businessName}<br />{user.email}</p>}
          <button className={`${s.navLink} ${s.logoutSide}`} onClick={logout} disabled={leaving}><Icon name="logout" />{t('common.logout')}</button>
        </div>
      </aside>
      <main className={s.main}>
        <div className={s.stack}>
          <header className={s.header}>
            <h1>{t('dashboard.title')}</h1>
            {user && <p>{t('dashboard.signedInAs', { business: user.businessName, email: user.email })}</p>}
            {user && <Link className={`btn ${s.scanBtn}`} href="/staff/"><Icon name="qr" />{t('dashboard.scan')}</Link>}
            {user?.admin && <Link className={`btn btn-secondary ${s.scanBtn} ${s.adminBtn}`} href="/admin/">{t('dashboard.admin')}</Link>}
          </header>
          {loading && <p className="muted">{t('common.loading')}</p>}
          {!loading && !user && <p className="error">{t('dashboard.sessionError')}</p>}
          {user && (
            <>
              <Stats />
              <Clients ownerEmail={user.email} />
              <CardEditor businessName={user.businessName} onRenamed={setShopName} />
              <Messages />
              <StaffManager />
              <JoinLink businessId={user.businessId} />
              <PosterPanel businessId={user.businessId} businessName={user.businessName} />
              <ConnectKeys />
              <Settings />
            </>
          )}
        </div>
      </main>
    </div>
  );
}
