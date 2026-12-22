'use client';

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { useT } from '@/components/I18nProvider';
import { intlLocale } from '@/lib/i18n';
import { IlloSvg } from '@/components/illustration/IlloSvg';
import { LogoMark } from '@/components/landing/Logo';
import { Icon } from '@/components/landing/Icon';
import { WalletPass } from '@/components/landing/WalletPass';
import { PASS_BY_SLUG } from '@/components/landing/passes';
import { useTween } from '@/components/landing/features/useTicker';
import { LockMini } from './LockMini';
import { buildPlan, type BizType } from './askBiome';

type Stage = 'reading' | 'typing' | 'done';
const CPS = 85; // characters per second while "typing out"
const READ_MS = 650;
const CHIPS: BizType[] = ['cafe', 'bakery', 'barber', 'kebab'];
const prefersReduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** `children` (optional) go between the intro and the form; the result panel then only appears once something is submitted. */
export function AskHero({ children }: { children?: ReactNode }) {
  const { t, locale } = useT();
  const inputId = useId();
  const [text, setText] = useState('');
  // null = the static sample (shown on first paint, without JS and while nothing has been submitted)
  const [sent, setSent] = useState<{ text: string; n: number } | null>(null);
  const [stage, setStage] = useState<Stage>('done');
  const [typed, setTyped] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  const total = useRef(0);

  const plan = buildPlan(sent ? sent.text : t('v2.ask.placeholder'));
  const pass = PASS_BY_SLUG[plan.slug];
  const typeLabel = t(`v2.type.${plan.type}`);
  const shop = plan.city ? `${typeLabel} · ${plan.city}` : typeLabel;
  const reward = t(`landing.passes.${plan.slug}.reward`);
  const rule = t('v2.res.rule', { n: plan.stamps });
  const pushTitle = t('v2.res.pushTitle');
  const pushBody = t(`v2.push.${plan.type}`);
  const segs = [reward, rule, pushBody];
  total.current = segs.reduce((n, s) => n + s.length, 0);

  const eur = (n: number, digits = 0) => {
    try { return new Intl.NumberFormat(intlLocale(locale), { style: 'currency', currency: 'EUR', maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(n); } catch { return `${n} €`; }
  };
  const nf = (n: number) => new Intl.NumberFormat(intlLocale(locale)).format(n);

  // "reading" -> "typing"
  useEffect(() => {
    if (stage !== 'reading') return;
    const id = window.setTimeout(() => setStage('typing'), READ_MS);
    return () => window.clearTimeout(id);
  }, [stage]);
  // the streaming effect: a character counter over the three texts
  useEffect(() => {
    if (stage !== 'typing') return;
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const n = Math.floor(((now - t0) / 1000) * CPS);
      if (n >= total.current) { setTyped(total.current); setStage('done'); return; }
      setTyped(n);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [stage, sent?.n]);

  const run = (value: string) => {
    const v = value.trim() || t('v2.ask.placeholder');
    setSent((s) => ({ text: v, n: (s?.n ?? 0) + 1 }));
    setTyped(0);
    if (prefersReduced()) setStage('done'); else setStage('reading');
  };
  // after the render, because the panel may only have been mounted by this submit
  useEffect(() => {
    const el = panel.current;
    if (sent && el && el.getBoundingClientRect().top > window.innerHeight * 0.62) el.scrollIntoView({ behavior: prefersReduced() ? 'auto' : 'smooth', block: 'start' });
  }, [sent]);
  const onSubmit = (e: FormEvent) => { e.preventDefault(); run(text); };

  const done = stage === 'done';
  const part = (i: number) => {
    if (done) return segs[i];
    const off = segs.slice(0, i).reduce((n, s) => n + s.length, 0);
    return segs[i].slice(0, Math.max(0, typed - off));
  };
  const typingIdx = done ? -1 : segs.findIndex((s, i) => typed < segs.slice(0, i + 1).reduce((n, x) => n + x.length, 0));
  const extra = useTween(done ? plan.estimate.extraMonth : 0, 1100);
  const live = sent && done
    ? t('v2.res.done', { shop, reward, n: plan.stamps, extra: eur(plan.estimate.extraMonth) })
    : '';
  const tags: { label: string; guess?: boolean }[] = [
    { label: typeLabel, guess: !plan.typeFound },
    plan.city ? { label: plan.city } : { label: t('v2.res.noCity'), guess: true },
    { label: t('v2.res.perDay', { n: nf(plan.guests) }), guess: !plan.guestsFound },
    { label: t('v2.res.spend', { n: eur(plan.spend, 2) }), guess: !plan.spendFound },
  ];
  const rewardOn = stage !== 'reading';
  const pushOn = done || typed >= segs[0].length + segs[1].length;

  return (
    <section className="v2-hero" id="top">
      <div className="v2-hero-in">
        <span className="v2-pill"><i aria-hidden="true" />{t('v2.hero.pill')}</span>
        <h1>{t('v2.hero.title1')} <span className="v2-h1b">{t('v2.hero.title2')}</span></h1>
        <p className="v2-sub">{t('v2.hero.sub')}</p>
      </div>
      {children}
      <div className="v2-hero-in">
        <form className="v2-ask" action="/signup/" method="get" onSubmit={onSubmit}>
          <label className="v2-ask-lbl" htmlFor={inputId}>{t('v2.ask.label')}</label>
          <div className="v2-ask-box">
            <span className="v2-ask-mark" aria-hidden="true"><LogoMark size={30} /></span>
            <input
              id={inputId} name="shop" type="text" value={text} maxLength={160} autoComplete="off" spellCheck={false} enterKeyHint="go"
              placeholder={t('v2.ask.placeholder')} onChange={(e) => setText(e.target.value)}
              aria-describedby={`${inputId}-hint`}
            />
            <button type="submit" className="btn btn-lg v2-go" aria-label={t('v2.ask.submit')}>
              <span>{t('v2.ask.submit')}</span><Icon name="arrow_forward" size={20} />
            </button>
          </div>
          <div className="v2-chips" role="group" aria-label={t('v2.ask.examples')}>
            <span className="v2-chips-l" aria-hidden="true">{t('v2.ask.examples')}</span>
            {CHIPS.map((c) => {
              const p = PASS_BY_SLUG[buildPlan(t(`v2.ask.ex.${c}`)).slug];
              return (
                <button key={c} type="button" className="v2-chip" onClick={() => { const ex = t(`v2.ask.ex.${c}`); setText(ex); run(ex); }}>
                  <span className="v2-chip-ico" style={{ background: p.bg }} aria-hidden="true"><IlloSvg data={p.mark} /></span>{t(`v2.ask.chip.${c}`)}
                </button>
              );
            })}
          </div>
          <p className="v2-local" id={`${inputId}-hint`}>{t('v2.ask.local')}</p>
        </form>
      </div>

      {(!children || sent) && <div className="v2-res" ref={panel} data-stage={stage} role="region" aria-label={t('v2.res.region')}>
        <p className="v2-sr" aria-live="polite">{live}</p>
        <header className="v2-res-top">
          <span className={`v2-badge-res${sent ? ' yours' : ''}`}>{sent ? t('v2.res.yours') : t('v2.res.example')}</span>
          {stage === 'reading' ? (
            <span className="v2-reading"><i aria-hidden="true" />{t('v2.res.reading')}</span>
          ) : (
            <ul className="v2-tags" aria-label={t('v2.res.understood')}>
              <li className="lead">{t('v2.res.understood')}</li>
              {tags.map((x) => <li key={x.label} className={x.guess ? 'guess' : ''}>{x.label}{x.guess && <em>{t('v2.res.guessed')}</em>}</li>)}
            </ul>
          )}
        </header>
        {sent && !plan.typeFound && done && <p className="v2-note" role="status">{t('v2.res.noType')}</p>}

        <div className="v2-res-grid">
          <div className="v2-blk v2-blk-card" data-on={rewardOn}>
            <h3 className="v2-h">{t('v2.res.h.card')}</h3>
            <div className="v2-pass">
              <WalletPass
                key={`${plan.slug}-${sent?.n ?? 0}`}
                pass={{ ...pass, name: shop }} filled={plan.filled} required={plan.stamps} holder={t('v2.res.holder')} reward={reward}
                rich chips={false} announce={false} confetti={false}
                ariaLabel={`${shop}: ${reward}`}
              />
            </div>
          </div>

          <div className="v2-col">
            <div className="v2-blk v2-blk-rule" data-on={rewardOn}>
              <h3 className="v2-h">{t('v2.res.h.rule')}</h3>
              <p className="v2-reward" aria-hidden={!done || undefined}>{part(0)}{typingIdx === 0 && <i className="v2-caret" />}</p>
              <p className="v2-rule">{part(1)}{typingIdx === 1 && <i className="v2-caret" />}</p>
            </div>
            <div className="v2-blk v2-blk-est" data-on={done}>
              <h3 className="v2-h">{t('v2.res.h.est')}</h3>
              <p className="v2-est-l">{t('v2.res.extra')}</p>
              <p className="v2-est-n"><span>≈ {eur(extra)}</span></p>
              <p className="v2-est-y">{t('v2.res.perYear', { n: eur(plan.estimate.extraYear) })}</p>
              <p className="v2-formula">{t('v2.res.formula', { guests: nf(plan.guests), spend: eur(plan.spend, 2), extra: eur(plan.estimate.extraMonth) })}</p>
            </div>
          </div>

          <div className="v2-blk v2-blk-push" data-on={pushOn}>
            <h3 className="v2-h">{t('v2.res.h.push')}</h3>
            <LockMini pass={pass} shop={shop} title={pushTitle} body={part(2)} when={t('v2.res.pushNow')} label={t('v2.res.lockLabel')} streaming={typingIdx === 2} />
            <p className="v2-push-when">{t('v2.res.pushWhen')}</p>
          </div>
        </div>

        <footer className="v2-res-foot">
          <Link href="/signup/" className="btn btn-xl btn-glow">{t('v2.res.cta')} <Icon name="arrow_forward" size={22} /></Link>
          <small>{t('v2.res.ctaNote')}</small>
        </footer>
      </div>}
    </section>
  );
}
