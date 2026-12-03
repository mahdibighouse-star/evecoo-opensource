'use client';

import type { ReactNode } from 'react';
import { useT } from '@/components/I18nProvider';
import { useTicker, mod } from '@/components/landing/features/useTicker';
import { useInsightStatus } from './pilotStore';

type IconId = 'moon' | 'users' | 'gift' | 'bell' | 'spark' | 'hand' | 'sun' | 'return' | 'mail';

/** Soft duotone glyphs on a 24 grid (round caps), one per kind of decision. */
function Glyph({ id }: { id: IconId }) {
  const p: Record<IconId, ReactNode> = {
    moon: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />,
    users: <><circle cx="9" cy="9" r="3.2" /><path d="M3.5 19c.6-3.2 2.7-5 5.5-5s4.9 1.8 5.5 5" /><circle cx="17" cy="10" r="2.4" /><path d="M16.5 14.2c2.4-.3 4 1.2 4.5 3.8" /></>,
    gift: <><rect x="4" y="10" width="16" height="10" rx="2" /><path d="M3 7.5h18v2.5H3zM12 7.5V20M12 7.5c-1-3.2-4.5-3.6-4.5-1.5 0 1.4 2 1.5 4.5 1.5Zm0 0c1-3.2 4.5-3.6 4.5-1.5 0 1.4-2 1.5-4.5 1.5Z" /></>,
    bell: <><path d="M6.5 16.5v-5a5.5 5.5 0 0 1 11 0v5l1.5 1.5h-14Z" /><path d="M10 20.5a2.2 2.2 0 0 0 4 0" /></>,
    spark: <path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9ZM18.5 16l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8Z" />,
    hand: <path d="M8.5 12V6.2a1.5 1.5 0 0 1 3 0V11m0-1.3V5a1.5 1.5 0 0 1 3 0v6m0-3.3a1.5 1.5 0 0 1 3 0V14c0 4-2.6 6.5-6 6.5-2.8 0-4.4-1.4-5.7-3.8L4 13.2a1.5 1.5 0 0 1 2.6-1.5l1.9 2.3" />,
    sun: <><circle cx="12" cy="12" r="3.8" /><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6" /></>,
    return: <path d="M9 7 4.5 11.5 9 16M5 11.5h9.5a5 5 0 0 1 0 10H12" />,
    mail: <><rect x="3.5" y="6" width="17" height="12" rx="2.2" /><path d="m4.5 7.5 7.5 6 7.5-6" /></>,
  };
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{p[id]}</svg>;
}

const POOL: { n: number; icon: IconId; mins: number }[] = [
  { n: 1, icon: 'moon', mins: 2 },
  { n: 2, icon: 'users', mins: 4 },
  { n: 3, icon: 'gift', mins: 7 },
  { n: 4, icon: 'bell', mins: 9 },
  { n: 5, icon: 'spark', mins: 12 },
  { n: 6, icon: 'hand', mins: 15 },
  { n: 7, icon: 'sun', mins: 18 },
  { n: 8, icon: 'return', mins: 21 },
];
const SHOWN = 5;
const STATES = ['suggested', 'approved', 'sent'] as const;
type State = (typeof STATES)[number];

function Row({ icon, doKey, whyKey, state, when, fresh, pinned }: { icon: IconId; doKey: string; whyKey: string; state: State; when: string; fresh: boolean; pinned?: boolean }) {
  const { t } = useT();
  return (
    <li className={`v2-feed-row${fresh ? ' fresh' : ''}${pinned ? ' pinned' : ''}`}>
      <div className="v2-feed-in">
        <span className={`v2-feed-ico i-${icon}`}><Glyph id={icon} /></span>
        <div className="v2-feed-tx">
          <b>{t(doKey)}</b>
          <small><span>{t('v2.pilot.why')}</span> {t(whyKey)}</small>
        </div>
        <div className="v2-feed-end">
          <span className={`v2-state s-${state}`} aria-label={t('v2.state.label', { s: t(`v2.state.${state}`) })}><i aria-hidden="true" />{t(`v2.state.${state}`)}</span>
          <time>{when}</time>
        </div>
      </div>
    </li>
  );
}

export function Pilot() {
  const { t } = useT();
  const { ref, tick, active } = useTicker(3000);
  const insight = useInsightStatus();
  const pinned = insight === 'approved' || insight === 'sent';
  const rows = Array.from({ length: SHOWN }, (_, age) => {
    const k = tick - age;
    return { k, age, ev: POOL[mod(k, POOL.length)] };
  });
  const when = (age: number, mins: number) => (age === 0 && tick > 0 ? t('v2.pilot.now') : t('v2.pilot.ago', { n: mins + age }));
  const items: [string, string, string][] = [['p1', 'p1b', 'users'], ['p2', 'p2b', 'hand'], ['p3', 'p3b', 'moon']];

  return (
    <section className="v2-sec v2-pilot" id="pilot">
      <div className="v2-pilot-in">
        <div className="v2-pilot-copy" data-reveal>
          <span className="eyebrow">{t('v2.pilot.eyebrow')}</span>
          <h2>{t('v2.pilot.title1')} <span className="blue">{t('v2.pilot.title2')}</span></h2>
          <p className="v2-lede">{t('v2.pilot.sub')}</p>
          <ul className="v2-points">
            {items.map(([a, b, icon]) => (
              <li key={a}>
                <span className="v2-pt-ico"><Glyph id={icon as IconId} /></span>
                <span><b>{t(`v2.pilot.${a}`)}</b><small>{t(`v2.pilot.${b}`)}</small></span>
              </li>
            ))}
          </ul>
        </div>

        <div className="v2-feed" ref={ref} data-reveal>
          <div className="v2-feed-top">
            <b>{t('v2.pilot.feed')}</b>
            <span className="v2-feed-tags">
              <span className={`v2-live${active ? ' on' : ''}`}><i />{t('v2.pilot.live')}</span>
              <span className="v2-demo">{t('v2.pilot.demo')}</span>
            </span>
          </div>
          <ul className="v2-feed-list" aria-label={t('v2.pilot.feed')}>
            {pinned && <Row key="insight" icon="mail" doKey="v2.pilot.e0.do" whyKey="v2.pilot.e0.why" state={insight === 'sent' ? 'sent' : 'approved'} when={t('v2.pilot.now')} fresh pinned />}
            {rows.slice(0, pinned ? SHOWN - 1 : SHOWN).map(({ k, age, ev }) => {
              const state = STATES[Math.min(age, 2)];
              return <Row key={k} icon={ev.icon} doKey={`v2.pilot.e${ev.n}.do`} whyKey={`v2.pilot.e${ev.n}.why`} state={state} when={when(age, ev.mins)} fresh={age === 0 && tick > 0} />;
            })}
          </ul>
          <p className="v2-feed-foot">{t('v2.pilot.foot')}</p>
        </div>
      </div>
    </section>
  );
}
