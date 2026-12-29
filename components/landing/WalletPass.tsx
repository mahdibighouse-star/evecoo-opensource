'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react';
import { useT } from '@/components/I18nProvider';
import { IlloSvg } from '@/components/illustration/IlloSvg';
import { StampGrid } from '@/components/illustration/StampGrid';
import { QrMock } from './features/shared';
import type { PassLike } from './passes';
import { clampStamps, isRewardReady, progressRatio, shortCardId, stampsLeft, tierFor, type TierId } from './passmath';
import './walletpass.css';

export type ChipKey = 'next' | 'birthday' | 'since';

export type WalletPassBack = {
  /** Business address; null hides the line, undefined shows a placeholder. */
  address?: string | null;
  /** Opening hours; same null/undefined rule. */
  hours?: string | null;
  /** Reward terms; defaults to a generic sentence built from the reward. */
  terms?: string;
  /** Validity line; null hides it, undefined shows the default "valid 12 months" copy. */
  expires?: string | null;
  /** When set the wallet pills become links. */
  links?: { apple?: string; google?: string };
};

export type WalletPassProps = {
  pass: PassLike;
  /** Stamps collected; defaults to the demo state in passes.ts. */
  filled?: number;
  /** Stamps needed; defaults to pass.stampsRequired. */
  required?: number;
  /** Overrides pass.holder. */
  holder?: string;
  /** Overrides the reward line (live designer). */
  reward?: string;
  /** Hides the stamp grid (small scanner preview). */
  compact?: boolean;
  className?: string;

  /* ---- v2 (all optional, off unless `rich`) ---- */
  /** Turns on every v2 feature below; each can still be overridden individually. */
  rich?: boolean;
  /** Pointer tilt, moving sheen and edge light (fine pointers only, never with reduced motion). */
  tilt?: boolean;
  /** Click / Enter / Space flips the card to its back face. */
  flip?: boolean;
  /** Progress ring, "plus que N tampons" line, reward-ready state, +1 floater. */
  progress?: boolean;
  /** Tier badge from lifetime visits. */
  tier?: boolean;
  /** "N visites ce mois" indicator. */
  streak?: boolean;
  /** Secondary info chips; true = all three. */
  chips?: boolean | readonly ChipKey[];
  /** Lifetime visits for the tier (default pass.visits). */
  visits?: number;
  /** Visits this month for the streak (default pass.streak). */
  visitsThisMonth?: number;
  /** Overrides for the chip values. */
  info?: Partial<Record<ChipKey, string>>;
  /** Controlled flip state; pair with onFlipChange. */
  flipped?: boolean;
  onFlipChange?: (flipped: boolean) => void;
  /** Opaque id for the short card number on the back. */
  cardId?: string;
  /** Real QR as an SVG string; falls back to the demo QR. */
  qrSvg?: string;
  qrAlt?: string;
  qrHint?: string;
  back?: WalletPassBack;
  /** Visually hidden live region for flip / stamp / reward announcements (default true when v2 is on). */
  announce?: boolean;
  /** Confetti-lite when the last stamp lands (default true). */
  confetti?: boolean;
  /** Accessible name of the group. */
  ariaLabel?: string;
  /** Non-interactive copy (off-screen carousel slides). */
  inactive?: boolean;
};

const CONFETTI = Array.from({ length: 14 }, (_, i) => {
  const a = (i / 14) * Math.PI * 2;
  return { x: Math.cos(a) * (14 + (i % 3) * 5), y: Math.sin(a) * (10 + (i % 3) * 4) - 6, r: (i * 71) % 360, d: (i % 4) * 0.03, c: i % 3 };
});

const FlipIcon = () => (
  <svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.7" /><path d="M20 4v4.7h-4.7" /><path d="M20 12a8 8 0 0 1-13.7 5.6L4 15.3" /><path d="M4 20v-4.7h4.7" />
  </svg>
);

/**
 * The one wallet pass used across the product. It scales with its container width: every length is in cqw.
 * Without any v2 prop it renders the original compact pass (header, strip, stamps, fields, QR).
 * With `rich` (or individual flags) it gains tilt + sheen, a flippable back, a progress ring, tier and
 * streak badges, info chips and live stamp animations. See docs in walletpass.css.
 */
export function WalletPass(p: WalletPassProps) {
  const { pass, filled, required, holder, reward, compact = false, className } = p;
  const { t, locale } = useT();
  const rich = !!p.rich;
  const tiltOn = p.tilt ?? rich;
  const flipOn = p.flip ?? rich;
  const progressOn = p.progress ?? rich;
  const tierOn = p.tier ?? rich;
  const streakOn = p.streak ?? rich;
  const chipKeys: readonly ChipKey[] = p.chips === true || (p.chips === undefined && rich) ? ['next', 'birthday', 'since'] : Array.isArray(p.chips) ? p.chips : [];
  const v2 = tiltOn || flipOn || progressOn || tierOn || streakOn || chipKeys.length > 0;
  const live = p.announce ?? v2;

  const n = required ?? pass.stampsRequired;
  const k = clampStamps(filled ?? pass.current ?? 0, n);
  const left = stampsLeft(k, n);
  const ready = isRewardReady(k, n);
  const cols = Math.ceil(n / 2);
  const size = cols >= 5 ? 14 : 15;
  const rewardText = reward ?? t(`landing.passes.${pass.slug}.reward`);
  const vars = { '--wp-bg': pass.bg, '--wp-fg': pass.fg, '--wp-label': pass.label, '--stamp-bg': pass.bg } as CSSProperties;
  const grid = { '--stamp-size': `${size}cqw`, gridTemplateColumns: `repeat(${cols}, ${size}cqw)`, gap: '1.6cqw' } as CSSProperties;

  /* ---- flip ---- */
  const [flippedState, setFlippedState] = useState(false);
  const flipped = flipOn && (p.flipped ?? flippedState);
  const [msg, setMsg] = useState('');
  const wantFocus = useRef(false);
  const frontBtn = useRef<HTMLButtonElement>(null);
  const backBtn = useRef<HTMLButtonElement>(null);
  const setFlip = useCallback((v: boolean, fromUi = true) => {
    if (fromUi) wantFocus.current = true;
    if (p.flipped === undefined) setFlippedState(v);
    p.onFlipChange?.(v);
  }, [p.flipped, p.onFlipChange]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = () => { if (!p.inactive) { setFlip(!flipped); setMsg(t(!flipped ? 'wallet.announceBack' : 'wallet.announceFront')); } };
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (wantFocus.current) { wantFocus.current = false; (flipped ? backBtn : frontBtn).current?.focus({ preventScroll: true }); }
  }, [flipped]);
  const onCardClick = (e: MouseEvent) => {
    if (!flipOn || p.inactive) return;
    if ((e.target as HTMLElement).closest('a,button')) return;
    if (window.getSelection()?.toString()) return;
    toggle();
  };

  /* ---- pointer tilt (mouse only; CSS neutralises it for reduced motion) ---- */
  const tiltEl = useRef<HTMLDivElement>(null);
  const raf = useRef(0);
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!tiltOn || p.inactive || e.pointerType !== 'mouse' || flipped) return;
    const el = tiltEl.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      el.style.setProperty('--rx', `${((0.5 - py) * 9).toFixed(2)}deg`);
      el.style.setProperty('--ry', `${((px - 0.5) * 11).toFixed(2)}deg`);
      el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
      el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
      el.style.setProperty('--sx', ((px - 0.5) * 2).toFixed(2));
      el.style.setProperty('--sy', ((py - 0.5) * 2).toFixed(2));
      el.dataset.hot = '1';
    });
  };
  const onLeave = () => {
    cancelAnimationFrame(raf.current);
    const el = tiltEl.current;
    if (!el) return;
    for (const v of ['--rx', '--ry', '--mx', '--my', '--sx', '--sy']) el.style.removeProperty(v);
    delete el.dataset.hot;
  };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  /* ---- pause animations off-screen ---- */
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el || !v2 || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) delete el.dataset.off; else el.dataset.off = '1'; }, { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, [v2]);

  /* ---- live updates: +1 floater, ring animation, reward-ready burst ---- */
  const prev = useRef(k);
  const [bump, setBump] = useState(0);
  const [burst, setBurst] = useState(0);
  useEffect(() => {
    const was = prev.current;
    prev.current = k;
    if (k > was && progressOn) {
      setBump((b) => b + 1);
      if (isRewardReady(k, n) && !isRewardReady(was, n)) {
        if (p.confetti ?? true) setBurst((b) => b + 1);
        setMsg(t('wallet.rewardReady'));
      } else setMsg(t('wallet.stampAdded', { a: k, b: n }));
    }
  }, [k, n, progressOn]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- derived copy ---- */
  const visits = p.visits ?? pass.visits ?? 0;
  const tierId: TierId = tierFor(visits);
  const month = p.visitsThisMonth ?? pass.streak ?? 0;
  const sinceLabel = (() => {
    if (p.info?.since) return p.info.since;
    const m = /^(\d{4})-(\d{2})$/.exec(pass.since ?? '');
    if (!m) return '';
    try { return new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.UTC(+m[1], +m[2] - 1, 1)); } catch { return `${m[2]}/${m[1]}`; }
  })();
  const chipVal: Record<ChipKey, string> = { next: p.info?.next ?? t('wallet.chip.nextVal'), birthday: p.info?.birthday ?? t('wallet.chip.birthdayVal'), since: sinceLabel };
  const chips = chipKeys.filter((c) => chipVal[c]);
  const id = shortCardId(p.cardId ?? pass.slug + pass.name);
  const bk = p.back ?? {};

  const logoMark = pass.logo ? <img className="wp-mark wp-mark-img" src={pass.logo} alt="" /> : null;
  const mark = logoMark ?? (pass.mark ? <IlloSvg data={pass.mark} className="wp-mark" /> : <span className="wp-mark wp-mark-plain" aria-hidden="true">{(pass.name.trim()[0] ?? '·').toUpperCase()}</span>);
  const showQrFront = !flipOn;
  const label = p.ariaLabel ?? (v2 ? t('wallet.aria', { name: pass.name, a: k, b: n }) : undefined);

  const paper = pass.wallpaper ? <div className="wp-paper" style={{ backgroundImage: `url("${pass.wallpaper}")`, '--photo': pass.wallpaper.startsWith('data:') ? '14%' : '0%' } as CSSProperties} aria-hidden="true" /> : null;
  const front = (
    <div className={`wp wp-front${compact ? ' is-compact' : ''}${progressOn ? ' has-prog' : ''}`} style={vars} aria-hidden={flipped || undefined} inert={flipped || undefined}>
      {paper}
      <div className="wp-head">
        {mark}
        <b>{pass.name}</b>
        <span className="wp-holder"><small>{t('landing.passes.lblName')}</small>{holder ?? pass.holder}</span>
      </div>
      <div className="wp-strip">
        {pass.strip ? <IlloSvg data={pass.strip} /> : <span className="wp-strip-plain" aria-hidden="true" />}
        {(tierOn || streakOn) && (
          <div className="wp-badges">
            {tierOn && <span className={`wp-badge tier-${tierId}`}><i aria-hidden="true" />{t(`wallet.tier.${tierId}`)}</span>}
            {streakOn && month > 0 && <span className="wp-badge wp-streak"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12.5 2.5c.4 3-1.2 4.6-2.6 6.2C8.5 10.3 7 12 7 14.6A5.2 5.2 0 0 0 12.2 20c3 0 5.3-2.3 5.3-5.3 0-2.2-1-3.5-2-4.8.1 1.4-.5 2.4-1.4 2.9.4-3.8-.2-7.3-1.6-10.3Z" fill="currentColor" /></svg>{t('wallet.streak', { count: month })}</span>}
          </div>
        )}
        {flipOn && (
          <button ref={frontBtn} type="button" className="wp-flipbtn" aria-label={t('wallet.flipToBack')} aria-pressed={flipped} onClick={toggle} tabIndex={p.inactive ? -1 : undefined}>
            <FlipIcon />
          </button>
        )}
      </div>
      {!compact && <StampGrid className="wp-stamps" name={pass.stamp} n={n} filled={k} tone="mono" style={grid} image={pass.stampImage ?? undefined} />}
      {progressOn && (
        <div className={`wp-prog${ready ? ' is-ready' : ''}`}>
          <span className="wp-ring" role="progressbar" aria-valuemin={0} aria-valuemax={n} aria-valuenow={k} aria-label={t('landing.passes.lblProg')}>
            <svg viewBox="0 0 44 44" aria-hidden="true" focusable="false">
              <circle className="wp-ring-track" cx="22" cy="22" r="19" pathLength={100} />
              <circle className="wp-ring-bar" cx="22" cy="22" r="19" pathLength={100} strokeDasharray={`${(progressRatio(k, n) * 100).toFixed(2)} 100`} transform="rotate(-90 22 22)" />
            </svg>
            <span className={`wp-ring-n${n >= 10 ? " is-long" : ""}`}><b>{k}</b><i>/{n}</i></span>
            {bump > 0 && <span className="wp-plus" key={bump} aria-hidden="true">+1</span>}
          </span>
          <span className="wp-prog-txt">
            {ready ? (
              <>
                <span className="wp-ready"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m12 2.6 2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 16.7 6.4 19.9l1.2-6.3L3 9.2l6.3-.8Z" fill="currentColor" /></svg>{t('wallet.rewardReady')}</span>
                <small>{t('wallet.rewardReadyHint')}</small>
              </>
            ) : (
              <>
                <strong>{t('wallet.remaining', { count: left })}</strong>
                <small>{rewardText}</small>
              </>
            )}
          </span>
          {burst > 0 && (
            <span className="wp-confetti" key={burst} aria-hidden="true">
              {CONFETTI.map((c, i) => <i key={i} className={`c${c.c}`} style={{ '--x': `${c.x}cqw`, '--y': `${c.y}cqw`, '--r': `${c.r}deg`, '--dl': `${c.d}s` } as CSSProperties} />)}
            </span>
          )}
        </div>
      )}
      <div className="wp-fields">
        <span><small>{t('landing.passes.lblReward')}</small>{rewardText}</span>
        {pass.slug !== 'custom' && <span><small>{t('landing.passes.lblBy')}</small>{t('common.appName')}</span>}
        {!progressOn && <span><small>{t('landing.passes.lblProg')}</small>{t('landing.passes.progress', { a: k, b: n })}</span>}
      </div>
      {chips.length > 0 && (
        <div className="wp-chips">
          {chips.map((c) => <span key={c} className="wp-chip"><small>{t(`wallet.chip.${c}`)}</small>{chipVal[c]}</span>)}
        </div>
      )}
      {showQrFront && <div className="wp-qr"><QrMock size="100%" /></div>}
      {tiltOn && <span className="wp-sheen" aria-hidden="true" />}
    </div>
  );

  const walletPill = (kind: 'apple' | 'google') => {
    const text = t(`wallet.add.${kind}`);
    const href = bk.links?.[kind];
    return href ? <a className={`wp-pill ${kind}`} href={href}>{text}</a> : <span className={`wp-pill ${kind}`}>{text}</span>;
  };

  const backFace = flipOn && (
    <div className="wp wp-back" style={vars} aria-hidden={!flipped || undefined} inert={!flipped || undefined}>
      {paper}
      <div className="wp-head">
        {mark}
        <b>{pass.name}</b>
        <span className="wp-holder"><small>{t('wallet.cardNo')}</small><span className="wp-mono">{id}</span></span>
      </div>
      <div className="wp-qr wp-qr-big" role="img" aria-label={p.qrAlt ?? t('wallet.qrAlt')}>
        {p.qrSvg ? <span className="wp-qr-svg" dangerouslySetInnerHTML={{ __html: p.qrSvg }} /> : <QrMock size="100%" />}
      </div>
      <p className="wp-qr-hint">{p.qrHint ?? t('wallet.qrHint')}</p>
      <dl className="wp-info">
        <div><dt>{t('wallet.back.terms')}</dt><dd>{bk.terms ?? t('wallet.back.termsBody', { n, reward: rewardText })}</dd></div>
        {bk.expires !== null && <div><dt>{t('wallet.back.validity')}</dt><dd>{bk.expires ?? t('wallet.back.validityBody')}</dd></div>}
        {bk.address !== null && <div><dt>{t('wallet.back.address')}</dt><dd>{bk.address ?? t('wallet.back.addressPh')}</dd></div>}
        {bk.hours !== null && <div><dt>{t('wallet.back.hours')}</dt><dd>{bk.hours ?? t('wallet.back.hoursPh')}</dd></div>}
      </dl>
      {pass.slug !== 'custom' && <div className="wp-pills">{walletPill('apple')}{walletPill('google')}</div>}
      <button ref={backBtn} type="button" className="wp-backbtn" onClick={toggle} tabIndex={p.inactive ? -1 : undefined}>
        <span className="wp-backbtn-i"><FlipIcon /></span>{t('wallet.flipToFront')}
      </button>
      {tiltOn && <span className="wp-sheen" aria-hidden="true" />}
    </div>
  );

  const cls = ['wp-box', v2 ? 'wpx' : '', className].filter(Boolean).join(' ');
  if (!v2) return <div className={cls}>{front}</div>;
  return (
    <div className={cls} ref={root} data-flipped={flipped ? 'true' : 'false'} data-tilt={tiltOn || undefined} data-flippable={flipOn || undefined} data-ready={ready || undefined}>
      <div className="wp-stage">
        <div
          ref={tiltEl}
          className="wp-tilt"
          role="group"
          aria-label={label}
          aria-roledescription={flipOn ? t('wallet.roleDesc') : undefined}
          onPointerMove={onMove}
          onPointerLeave={onLeave}
          onClick={onCardClick}
        >
          <div className="wp-flip">
            {front}
            {backFace}
          </div>
        </div>
      </div>
      {live && <span className="wp-sr" role="status" aria-live="polite">{msg}</span>}
    </div>
  );
}
