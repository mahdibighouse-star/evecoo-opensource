'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useT } from '@/components/I18nProvider';
import { LocaleSwitcher } from '@/components/LocaleSwitcher';
import { SECTIONS } from '@/components/landing/variants';
import './compare.css';

/** Width the landing page is laid out at inside each preview; the iframe is then scaled down to its column. */
const FRAME_W = 1280;
const FRAME_H = 800;
/** Short sections get a shorter frame. */
const FRAME_HS: Record<string, number> = { logos: 300 };
/** Anchor on the full page for each section (sections without one open at the top). */
const ANCHOR: Record<string, string> = { features: 'features', how: 'how', bento: 'benefits', problem: 'problem', service: 'service', dash: 'dashboard', pricing: 'pricing', faq: 'faq' };

function Preview({ src, title, h = FRAME_H }: { src: string; title: string; h?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.3);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setScale(Math.max(0.1, el.clientWidth / FRAME_W));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="cp-view" ref={box} style={{ height: h * scale }}>
      <iframe
        src={src}
        title={title}
        loading="lazy"
        tabIndex={-1}
        scrolling="no"
        style={{ width: FRAME_W, height: h, transform: `scale(${scale})` }}
      />
    </div>
  );
}

const frameTitle = (a: string, b: string) => `${a} ${b}`;

export default function ComparePage() {
  const { t } = useT();
  const title = t('compare.title');
  useEffect(() => { document.title = `${title} | ${t('common.appName')}`; }, [title, t]);
  const multi = Object.entries(SECTIONS).filter(([, d]) => Object.keys(d.variants).length > 1);
  const name = (v: string) => (v === 'a' ? t('compare.current') : v === 'b' ? t('compare.new') : v.toUpperCase());

  return (
    <div className="cp">
      <header className="cp-top">
        <div className="cp-top-in">
          <Link href="/" className="cp-back">&larr; {t('compare.back')}</Link>
          <LocaleSwitcher />
        </div>
      </header>
      <main className="cp-main">
        <div className="cp-head">
          <h1>{title}</h1>
          <p>{t('compare.sub')}</p>
          <div className="cp-actions">
            <Link href="/?all=b" className="btn btn-glow cp-all">{t('compare.allB')}</Link>
            <Link href="/version2/" className="btn btn-secondary cp-v2">{t('compare.v2')} &rarr;</Link>
          </div>
        </div>
        {multi.map(([s, d]) => (
          <section className="cp-row" key={s} aria-labelledby={`cp-${s}`}>
            <h2 id={`cp-${s}`}>{d.label}</h2>
            <div className="cp-grid" style={{ ['--n' as string]: Object.keys(d.variants).length }}>
              {Object.keys(d.variants).map((v) => {
                const hash = ANCHOR[s] ? `#${ANCHOR[s]}` : '';
                return (
                  <figure className="cp-card" key={v}>
                    <figcaption>
                      <b>{name(v)}</b>
                      <Link href={`/?${s}=${v}${hash}`} target="_blank" rel="noopener">{t('compare.open')}</Link>
                    </figcaption>
                    <Preview h={FRAME_HS[s]} src={`/?${s}=${v}&embed=1#${s}`} title={frameTitle(d.label, name(v))} />
                  </figure>
                );
              })}
            </div>
          </section>
        ))}
      </main>
    </div>
  );
}
