'use client';

import { Fragment, useEffect, useRef, type CSSProperties } from 'react';
import Link from 'next/link';
import { useT } from '@/components/I18nProvider';
import { Icon } from '../Icon';
import { HeroFlow } from '../hero/HeroFlow';
import { IlloSvg } from '@/components/illustration/IlloSvg';
import { backgroundsHeroField } from '@/components/illustration/illo-data';
import {
  GW, GH, INTRO_START, DEFAULT_COLORS, bowlTarget, paintBowl, collectChars, paintChars, clamp, smooth, hex,
  type Bowl, type BowlColors, type RevealColors,
} from './bowl';
import './herob.css';

const AV = ['#F4A261', '#E76F51', '#2A9D8F', '#264653', '#8E7DBE'];
type Part = string | { hl: string } | null; // null = <br>

function Split({ parts }: { parts: Part[] }) {
  const sr = parts.map((p) => (p === null ? ' ' : typeof p === 'string' ? p : p.hl)).join('').replace(/\s+/g, ' ').trim();
  const words = (text: string, hl: boolean) =>
    text.split(/(\s+)/).map((w, i) =>
      /^\s+$/.test(w) || w === '' ? w : (
        <span className="w" key={i}>
          {Array.from(w).map((c, j) => <span key={j} className={hl ? 'ch hl' : 'ch'} style={{ opacity: 0 }}>{c}</span>)}
        </span>
      ),
    );
  return (
    <>
      <span className="hb-sr">{sr}</span>
      <span aria-hidden="true">
        {parts.map((p, i) =>
          p === null ? <Fragment key={i}><br />{' '}</Fragment>
            : <Fragment key={i}>{typeof p === 'string' ? words(p, false) : words(p.hl, true)}</Fragment>,
        )}
      </span>
    </>
  );
}

/** Fixed background layer for variant B. Rendered before <main> (main sits above it, z-index 1). */
export function BowlAtmo() {
  return (
    <div className="atmo" id="atmo" aria-hidden="true">
      <canvas id="bg" width={GW} height={GH} />
    </div>
  );
}

/* The scroll table in bowl.ts is fitted to the old long statement; the statement now finishes at q~1.2, so the
   glow runs on a faster clock and still floods (table q=1.43) before the message completes. */
const GLOW_K = 1.3;

const cssHex = (cs: CSSStyleDeclaration, name: string, fb: string) => hex(cs.getPropertyValue(name).trim() || fb);

export function HeroBowl() {
  const { t } = useT();
  const appName = t('common.appName');
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const $ = <T extends HTMLElement>(sel: string) => el.querySelector<T>(sel);
    const hero = $('.hb-hero')!, stmt = $('#stmt')!;
    const atmo = document.getElementById('atmo')!;
    const canvas = document.getElementById('bg') as HTMLCanvasElement;
    const ctx = canvas.getContext('2d')!;
    const imageData = ctx.createImageData(GW, GH);
    const nav = document.querySelector<HTMLElement>('.site-nav');
    const rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const cs = getComputedStyle(document.documentElement);
    const cyan = cssHex(cs, '--glow-bowl-cyan', '#BFA8FA');
    const colors: BowlColors = { white: [255, 255, 255], lilac: cssHex(cs, '--glow-bowl-lilac', '#E4DAFF'), cyan };
    const accent = cssHex(cs, '--glow-accent', '#7C4DFF'), hl = cssHex(cs, '--glow-hl', '#7A5AF0');
    const ink = cssHex(cs, '--on-surface', '#071130');
    const light: RevealColors = { final: ink, hl, accent, ghost: [255, 255, 255] };

    const cH1 = collectChars($('#h1')!), cSt = collectChars(stmt);
    const h1p = (p: number) => paintChars(cH1, p, 0.35, light);
    const stp = (p: number) => paintChars(cSt, p, 0.16, light);

    let aspect = innerWidth / innerHeight;
    let cur: Bowl = { ...bowlTarget(0) };
    let tgt: Bowl = { ...cur };
    const draw = (drift: { t: number } | null) => {
      const solid = paintBowl(imageData.data, cur, aspect, drift, colors);
      ctx.putImageData(imageData, 0, 0);
      return solid;
    };
    const rgbHex = '#' + cyan.map((v) => v.toString(16).padStart(2, '0')).join('');

    /* reduced motion: draw the q=0 bowl once, everything else in its final state */
    if (rm) {
      el.classList.add('hb-rm');
      hero.classList.add('hb-ready');
      h1p(1); stp(1);
      draw(null);
      const onResize = () => { aspect = innerWidth / innerHeight; draw(null); };
      addEventListener('resize', onResize);
      return () => { removeEventListener('resize', onResize); el.classList.remove('hb-rm'); };
    }

    h1p(0); stp(0);
    draw(null);

    let splitOff = 0;
    const measure = () => {
      aspect = innerWidth / innerHeight;
      const off = hero.getBoundingClientRect().top + scrollY;
      el.style.setProperty('--hb-top', `${Math.max(0, off)}px`);
      const st = el.querySelector<HTMLElement>('.statement');
      splitOff = (st ? st.getBoundingClientRect().bottom : innerHeight * 3) + scrollY;
    };
    measure();

    let raf = 0, running = false, solidStopped = false, introStart = -1, introDone = false, hidden = document.hidden;
    let y = scrollY, q = y / innerHeight, navOn = false;
    const win = window as unknown as { __bowlFrames?: number };
    win.__bowlFrames = 0;

    const active = () => !hidden && y < splitOff;
    const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; running = false; };

    const frame = (now: number) => {
      raf = 0;
      if (introStart < 0) introStart = now;
      const e = now - introStart;
      if (!introDone) {
        h1p(clamp(e / 1250));
        const u = smooth((e - 250) / 1050);
        cur = {
          tip: INTRO_START.tip + (tgt.tip - INTRO_START.tip) * u,
          half: INTRO_START.half + (tgt.half - INTRO_START.half) * u,
          soft: INTRO_START.soft + (tgt.soft - INTRO_START.soft) * u,
        };
        if (e >= 1300) { introDone = true; h1p(1); }
      } else {
        cur.tip += (tgt.tip - cur.tip) * 0.12;
        cur.half += (tgt.half - cur.half) * 0.12;
        cur.soft += (tgt.soft - cur.soft) * 0.12;
      }
      win.__bowlFrames!++;
      const solid = draw({ t: now });
      if (solid && introDone) { atmo.style.background = rgbHex; solidStopped = true; running = false; return; }
      if (!active()) { running = false; return; }
      raf = requestAnimationFrame(frame);
    };
    const start = () => {
      if (running || !active()) return;
      running = true; solidStopped = false;
      atmo.style.background = '#fff';
      raf = requestAnimationFrame(frame);
    };

    const onScroll = () => {
      y = scrollY; // read once
      const ih = innerHeight;
      q = y / ih;
      tgt = bowlTarget(q * GLOW_K);
      hero.style.opacity = String(Math.round((1 - smooth((q - 0.1) / 0.55)) * 1000) / 1000);
      const s = clamp((q - 0.2) / 0.75);
      stmt.style.transform = `translateY(${(0.205 * (1 - s) * (1 - s) * ih).toFixed(1)}px)`;
      const p = clamp((q - 0.25) / 0.95);
      stp(p);
      const on = p > 0.4;
      if (on !== navOn) { navOn = on; nav?.classList.toggle('on', on); }
      if (!running && introDone && (!solidStopped || q * GLOW_K < 1.43)) start();
    };
    let ticking = false;
    const onScrollRaf = () => { if (ticking) return; ticking = true; requestAnimationFrame(() => { ticking = false; onScroll(); }); };
    const onResize = () => { measure(); onScroll(); if (!running) draw(null); };
    const onVis = () => { hidden = document.hidden; if (hidden) stop(); else { onScroll(); start(); } };

    /* first rAF: ready, intro and canvas loop; paint h1 at p=0 until then */
    const boot = requestAnimationFrame(() => {
      hero.classList.add('hb-ready');
      onScroll();
      running = true;
      raf = requestAnimationFrame(frame);
    });
    addEventListener('scroll', onScrollRaf, { passive: true });
    addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVis);
    const ro = new ResizeObserver(() => { measure(); onScroll(); });
    ro.observe(document.body);

    return () => {
      cancelAnimationFrame(boot); stop(); ro.disconnect();
      removeEventListener('scroll', onScrollRaf); removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVis);
      nav?.classList.remove('on');
      atmo.style.background = '';
    };
  }, []);

  const d = (s: string) => ({ '--d': s }) as CSSProperties;
  return (
    <div ref={root} className="hb">
      <section className="hb-hero">
        <div className="hb-in">
          <div className="proof hb-fu" style={d('.15s')}>
            <span className="proof-faces">{[0, 1, 2, 3].map((i) => <span key={i} style={{ background: AV[i] }} />)}</span>
            <span className="proof-txt">
              <span className="stars" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <Icon key={i} name="star" size={13} fill />)}</span>
              <b>{t('landing.hero.badgeCount')}</b>
            </span>
          </div>
          <h1 id="h1">
            <Split parts={[t('landing.hero.title1'), ' ', null, t('landing.hero.title2'), ' ', null, { hl: t('landing.hero.title3') }]} />
          </h1>
          <p className="hero-sub hb-fu" style={d('.55s')}>
            {t('landing.hero.sub1')}{' '}<br />{t('landing.hero.sub2')}
          </p>
          <div className="hb-fu" style={d('.7s')}>
            <Link href="/signup" className="btn btn-xl btn-glow">{t('landing.cta.create')} <Icon name="arrow_forward" size={22} /></Link>
          </div>
          <p className="hero-note hb-fu" style={d('.85s')}>
            <Icon name="lock" size={15} fill /> <span>{t('landing.hero.note1')}</span>
            <i className="sep" /> <span>{t('landing.hero.note2')}</span>
          </p>
        </div>
        <IlloSvg data={backgroundsHeroField} className="hb-field" preserveAspectRatio="xMidYMid slice" />
        <div className="hb-flow hb-fu" style={d('.95s')}>
          <HeroFlow
            bare
            copy={{
              once: t('landing.hero.once'),
              regulars: t('landing.hero.regulars'),
              label: t('landing.hero.flowLabel'),
              left: [t('landing.hero.walkin'), t('landing.hero.firstVisit'), t('landing.hero.oneTimeChip')],
              right: [t('landing.hero.newreg'), t('landing.hero.back'), t('landing.hero.plusStamp')],
            }}
          />
        </div>
      </section>

      <section className="statement">
        <div className="pin">
          <p id="stmt">
            <Split parts={[t('landing.heroB.stmt1', { appName }), ' ', { hl: t('landing.heroB.stmt1hl') }, null, t('landing.heroB.stmt2'), null, t('landing.heroB.stmt3'), null, t('landing.heroB.stmt4')]} />
          </p>
        </div>
      </section>

    </div>
  );
}
