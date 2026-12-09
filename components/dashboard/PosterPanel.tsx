'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '@/lib/client';
import type { Card } from '@/lib/types';
import { useT } from '@/components/I18nProvider';
import { backgroundsPosterCoffeeHills } from '@/components/illustration/illo-data';
import { buildPdf, deflateZlib, rgbaToRgb, PAGE_PT } from '@/lib/pdf';
import { drawPoster, illoToSvgDataUrl, lowerFirst, POSTER_PX, POSTER_RATIO, type PosterLayout, type PosterOptions, type PosterSize } from '@/lib/poster';
import { errorText } from './errorText';
import s from './dashboard.module.css';

const LAYOUTS: PosterLayout[] = ['classic', 'cafe', 'minimal'];
const LAYOUT_KEY = { classic: 'dashboard.poster.layout.classic', cafe: 'dashboard.poster.layout.cafe', minimal: 'dashboard.poster.layout.minimal' } as const;
const SIZES: PosterSize[] = ['A5', 'A4'];
const PREVIEW_W = 900;

export const CARD_SAVED_EVENT = 'biome:card-saved';

function slug(x: string): string {
  return x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'biome';
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function canvasBlob(c: HTMLCanvasElement, type: string, q?: number): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob'))), type, q));
}

export default function PosterPanel({ businessId, businessName }: { businessId: string; businessName: string }) {
  const { t, locale } = useT();
  const [card, setCard] = useState<Card | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [size, setSize] = useState<PosterSize>('A5');
  const [layout, setLayout] = useState<PosterLayout>('classic');
  const [url, setUrl] = useState(`/join/?id=${encodeURIComponent(businessId)}`);
  const [cafeImg, setCafeImg] = useState<HTMLImageElement | null>(null);
  const [fontTick, setFontTick] = useState(0);
  const [busy, setBusy] = useState<null | 'pdf' | 'png' | 'print'>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [printSrc, setPrintSrc] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const loadCard = useCallback(() => {
    api<Card>('/api/card').then(
      (c) => {
        setCard(c);
        setLoadError(null);
      },
      (e) => setLoadError(errorText(t, e)),
    );
  }, [t]);

  useEffect(() => {
    loadCard();
    const on = () => loadCard();
    window.addEventListener(CARD_SAVED_EVENT, on);
    return () => window.removeEventListener(CARD_SAVED_EVENT, on);
  }, [loadCard]);

  useEffect(() => {
    setUrl(`${window.location.origin}/join/?id=${encodeURIComponent(businessId)}`);
  }, [businessId]);

  // The café layout rasterizes the vector landscape once, only when it is first chosen.
  useEffect(() => {
    if (layout !== 'cafe' || cafeImg) return;
    const img = new Image();
    img.onload = () => setCafeImg(img);
    img.src = illoToSvgDataUrl(backgroundsPosterCoffeeHills, 1500);
  }, [layout, cafeImg]);

  // Canvas text needs the real family name and the weights loaded.
  useEffect(() => {
    let live = true;
    const fam = getComputedStyle(document.body).fontFamily;
    Promise.all([document.fonts.load(`500 40px ${fam}`), document.fonts.load(`700 40px ${fam}`)]).finally(() => live && setFontTick((n) => n + 1));
    return () => {
      live = false;
    };
  }, []);

  const options = useCallback((): PosterOptions | null => {
    if (!card) return null;
    const n = Math.max(2, Math.round(card.stampsRequired) || 2);
    return {
      layout,
      businessName,
      color: card.color,
      url,
      fontFamily: getComputedStyle(document.body).fontFamily,
      cafeImage: layout === 'cafe' ? cafeImg : null,
      text: {
        headline1: t('dashboard.poster.headline1', { n }),
        headline2: t('dashboard.poster.headline2', { reward: lowerFirst(card.reward) }),
        sub: t('dashboard.poster.sub'),
        scan: t('landing.poster.scan'),
        apple: t('landing.poster.apple'),
        google: t('landing.poster.google'),
        powered: t('dashboard.poster.powered'),
      },
    };
  }, [card, layout, businessName, url, cafeImg, t]);

  // Live preview: the very same drawing routine as the export, at lower resolution.
  useEffect(() => {
    const c = canvasRef.current;
    const o = options();
    if (!c || !o) return;
    c.width = PREVIEW_W;
    c.height = Math.round(PREVIEW_W * POSTER_RATIO);
    drawPoster(c, o);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options, fontTick, locale]);

  const renderFull = useCallback(
    (sz: PosterSize) => {
      const o = options();
      if (!o) throw new Error('no card');
      const c = document.createElement('canvas');
      c.width = POSTER_PX[sz][0];
      c.height = POSTER_PX[sz][1];
      drawPoster(c, o);
      return c;
    },
    [options],
  );

  async function run(kind: 'pdf' | 'png' | 'print') {
    if (busy || !card) return;
    setBusy(kind);
    setError(null);
    setStatus(t('dashboard.poster.working'));
    try {
      // let the "working" state paint before the heavy synchronous canvas work
      await new Promise((r) => setTimeout(r, 30));
      const canvas = renderFull(size);
      const base = `${t('dashboard.poster.fileName')}-${slug(businessName)}-${size}`;
      if (kind === 'png') {
        download(await canvasBlob(canvas, 'image/png'), `${base}.png`);
        setStatus(t('dashboard.poster.done', { file: `${base}.png` }));
      } else if (kind === 'pdf') {
        const ctx = canvas.getContext('2d')!;
        const rgba = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        const flate = await deflateZlib(rgbaToRgb(rgba));
        const image = flate
          ? { width: canvas.width, height: canvas.height, data: flate, filter: 'FlateDecode' as const }
          : { width: canvas.width, height: canvas.height, data: new Uint8Array(await (await canvasBlob(canvas, 'image/jpeg', 0.95)).arrayBuffer()), filter: 'DCTDecode' as const };
        const [wPt, hPt] = PAGE_PT[size];
        const pdf = buildPdf({ widthPt: wPt, heightPt: hPt, image, title: `${businessName} – ${t('dashboard.poster.title')}` });
        download(new Blob([pdf as BlobPart], { type: 'application/pdf' }), `${base}.pdf`);
        setStatus(t('dashboard.poster.done', { file: `${base}.pdf` }));
      } else {
        const blob = await canvasBlob(canvas, 'image/png');
        const src = URL.createObjectURL(blob);
        setPrintSrc((old) => {
          if (old) URL.revokeObjectURL(old);
          return src;
        });
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const img = document.querySelector<HTMLImageElement>('img[data-poster-print]');
        if (img) await img.decode().catch(() => undefined);
        document.body.classList.add('printing-poster');
        const done = () => {
          document.body.classList.remove('printing-poster');
          window.removeEventListener('afterprint', done);
        };
        window.addEventListener('afterprint', done);
        setStatus(null);
        window.print();
      }
    } catch {
      setStatus(null);
      setError(t('dashboard.poster.failed'));
    } finally {
      setBusy(null);
    }
  }

  const n = card ? Math.max(2, Math.round(card.stampsRequired) || 2) : 0;
  const headline = card ? `${t('dashboard.poster.headline1', { n })} ${t('dashboard.poster.headline2', { reward: lowerFirst(card.reward) })}` : '';
  const [pw, ph] = size === 'A5' ? ['148mm', '210mm'] : ['210mm', '297mm'];

  return (
    <section className={`${s.section} ${s.panel}`} id="poster" aria-labelledby="poster-title">
      <h2 id="poster-title">{t('dashboard.poster.title')}</h2>
      <p className={s.sub} style={{ marginTop: 0 }}>{t('dashboard.poster.intro')}</p>
      {!card && !loadError && <p className="muted">{t('common.loading')}</p>}
      {loadError && <p className="error" role="alert">{loadError}</p>}
      {card && (
        <div className={s.posterGrid}>
          <div className={s.posterControls}>
            <fieldset className={s.fieldset}>
              <legend className="label">{t('dashboard.poster.layout')}</legend>
              <div className={s.segment}>
                {LAYOUTS.map((l) => (
                  <label key={l} className={s.segLabel}>
                    <input type="radio" name="poster-layout" value={l} checked={layout === l} onChange={() => setLayout(l)} />
                    <span>{t(LAYOUT_KEY[l])}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset className={s.fieldset}>
              <legend className="label">{t('dashboard.poster.size')}</legend>
              <div className={s.segment}>
                {SIZES.map((z) => (
                  <label key={z} className={s.segLabel}>
                    <input type="radio" name="poster-size" value={z} checked={size === z} onChange={() => setSize(z)} />
                    <span>{z}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className={s.posterButtons}>
              <button className="btn" type="button" disabled={!!busy} onClick={() => run('pdf')}>{t('dashboard.poster.pdf')}</button>
              <button className="btn btn-secondary" type="button" disabled={!!busy} onClick={() => run('png')}>{t('dashboard.poster.png')}</button>
              <button className="btn btn-secondary" type="button" disabled={!!busy} onClick={() => run('print')}>{t('dashboard.poster.print')}</button>
            </div>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: '.875rem' }}>{t('dashboard.poster.hint')}</p>
            <p className="muted" role="status" aria-live="polite" style={{ margin: 0, minHeight: '1.4em', fontSize: '.9rem', wordBreak: 'break-all' }}>{status}</p>
            {error && <p className="error" role="alert">{error}</p>}
          </div>
          <div className={s.posterStage}>
            <div className={s.previewLabel}>{t('dashboard.poster.preview')} · {size}</div>
            <canvas ref={canvasRef} className={s.posterCanvas} role="img" aria-label={t('dashboard.poster.alt', { business: businessName, headline })} />
          </div>
        </div>
      )}
      {printSrc &&
        createPortal(
          <div className={s.printRoot} aria-hidden="true">
            <style>{`@page { size: ${size} portrait; margin: 0; }`}</style>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img data-poster-print="" src={printSrc} alt="" style={{ width: pw, height: ph }} />
          </div>,
          document.body,
        )}
    </section>
  );
}
