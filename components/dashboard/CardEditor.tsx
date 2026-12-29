'use client';

import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { api } from '@/lib/client';
import type { Card } from '@/lib/types';
import { useT } from '@/components/I18nProvider';
import StampCard from '@/components/StampCard';
import { IlloSvg } from '@/components/illustration/IlloSvg';
import { STAMP_NAMES, STAMPS } from '@/components/illustration/stamps';
import { DEFAULT_WALLPAPER, stampLook, WALLPAPERS, wallpaperUrl } from '@/lib/card-look';
import { resizeToDataUrl } from '@/lib/resize-image';
import { errorText } from './errorText';
import s from './dashboard.module.css';

const PREVIEW_STAMPS = 3;
const LOGO_SIDE = 400;
const STAMP_SIDE = 128;
const WALLPAPER_SIDE = 1000;
const SIDES = { logo: LOGO_SIDE, stamp: STAMP_SIDE, wallpaper: WALLPAPER_SIDE };
type ImageKind = keyof typeof SIDES;
const PALETTE = ['#0A1F4A', '#1F6F5B', '#0A6069', '#6D3BF5', '#7A1424', '#C4472D', '#3B2418', '#111111', '#E8B21A', '#E8C98E', '#F4B9CD', '#CDB8F0'];

export default function CardEditor({ businessName, onRenamed }: { businessName: string; onRenamed: (name: string) => void }) {
  const { t } = useT();
  const [loaded, setLoaded] = useState(false);
  const [shop, setShop] = useState(businessName);
  const [name, setName] = useState('');
  const [reward, setReward] = useState('');
  const [required, setRequired] = useState('10');
  const [color, setColor] = useState('#1F6F5B');
  const [icon, setIcon] = useState<string | null>(null);
  const [logo, setLogo] = useState<string | null>(null);
  const [stampImage, setStampImage] = useState<string | null>(null);
  const [wallpaper, setWallpaper] = useState<string | null>(null);
  const [wallpaperImage, setWallpaperImage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  function apply(c: Card) {
    setName(c.name);
    setReward(c.reward);
    setRequired(String(c.stampsRequired));
    setColor(c.color);
    setIcon(c.icon);
    setLogo(c.logo);
    setStampImage(c.stampImage);
    setWallpaper(c.wallpaper);
    setWallpaperImage(c.wallpaperImage);
  }

  useEffect(() => {
    api<Card>('/api/card').then(
      (c) => {
        apply(c);
        setLoaded(true);
      },
      (e) => setError(errorText(t, e)),
    );
  }, [t]);

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      apply(await api<Card>('/api/card', { method: 'PUT', body: { businessName: shop, name, reward, stampsRequired: Number(required), color, icon, wallpaper } }));
      setSaved(true);
      setShop(shop.trim());
      onRenamed(shop.trim());
      window.dispatchEvent(new Event('biome:card-saved'));
    } catch (e) {
      setError(errorText(t, e));
    } finally {
      setBusy(false);
    }
  }

  /** Uploads (file) or removes (null) the logo, own stamp image or wallpaper photo; the server returns the updated card. */
  async function image(kind: ImageKind, file: File | null) {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      let c: Card;
      if (file) {
        let data: string;
        try {
          data = await resizeToDataUrl(file, SIDES[kind]);
        } catch {
          setError(t('dashboard.card.imageError'));
          return;
        }
        c = await api<Card>(`/api/card/image/${kind}`, { method: 'PUT', body: { data } });
      } else {
        c = await api<Card>(`/api/card/image/${kind}`, { method: 'DELETE' });
      }
      // Only what this upload changed: the owner may have other unsaved edits.
      if (kind === 'logo') setLogo(c.logo);
      if (kind === 'stamp') { setStampImage(c.stampImage); setIcon(c.icon); }
      if (kind === 'wallpaper') { setWallpaperImage(c.wallpaperImage); setWallpaper(c.wallpaper); }
    } catch (e) {
      setError(errorText(t, e));
    } finally {
      setBusy(false);
    }
  }

  const pick = (kind: ImageKind) => (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    e.target.value = '';
    if (f) void image(kind, f);
  };

  const total = Math.max(2, Math.min(20, Math.round(Number(required)) || 2));

  return (
    <section className={`${s.section} ${s.panel}`} id="card">
      <h2>{t('dashboard.card.title')}</h2>
      {!loaded && !error && <p className="muted">{t('common.loading')}</p>}
      {loaded && (
        <div className={s.editor}>
          <form onSubmit={submit}>
            <div className="field">
              <label className="label" htmlFor="card-shop">{t('dashboard.card.shop')}</label>
              <input id="card-shop" className="input" value={shop} maxLength={100} required onChange={(e) => setShop(e.target.value)} aria-describedby="card-shop-hint" />
              <p className={s.hint} id="card-shop-hint">{t('dashboard.card.shopHint')}</p>
            </div>
            <div className="field">
              <label className="label" htmlFor="card-name">{t('dashboard.card.name')}</label>
              <input id="card-name" className="input" value={name} maxLength={60} required onChange={(e) => setName(e.target.value)} aria-describedby="card-name-hint" />
              <p className={s.hint} id="card-name-hint">{t('dashboard.card.nameHint')}</p>
            </div>
            <div className="field">
              <label className="label" htmlFor="card-reward">{t('dashboard.card.reward')}</label>
              <input id="card-reward" className="input" value={reward} maxLength={100} required onChange={(e) => setReward(e.target.value)} />
            </div>
            <div className="field">
              <label className="label" htmlFor="card-required">{t('dashboard.card.stampsRequired')}</label>
              <input id="card-required" className="input" type="number" min={2} max={20} step={1} value={required} required onChange={(e) => setRequired(e.target.value)} />
            </div>
            <div className="field">
              <label className="label" htmlFor="card-color">{t('dashboard.card.color')}</label>
              <div className={s.colorRow}>
                <input id="card-color" className={`input ${s.color}`} type="color" value={color} onChange={(e) => setColor(e.target.value)} />
                <span className={s.hex}>{color.toUpperCase()}</span>
              </div>
              <div className={s.palette} role="group" aria-label={t('dashboard.card.palette')}>
                {PALETTE.map((c) => (
                  <button key={c} type="button" className={s.swatch} style={{ background: c }} aria-label={c} aria-pressed={color.toUpperCase() === c} onClick={() => setColor(c)} />
                ))}
              </div>
            </div>

            <fieldset className={`field ${s.iconSet}`}>
              <legend className="label">{t('dashboard.card.wallpaper')}</legend>
              <div className={s.paperGrid}>
                {[...WALLPAPERS, ...(wallpaperImage ? ['custom'] : [])].map((n) => {
                  const url = wallpaperUrl(n, wallpaperImage);
                  const label = n === 'custom' ? t('dashboard.card.wallpaperOwn') : t(`dashboard.card.wallpapers.${n}`);
                  const on = (wallpaper ?? DEFAULT_WALLPAPER) === n;
                  return (
                    <label key={n} className={s.paperOpt}>
                      <input type="radio" name="wallpaper" value={n} checked={on} onChange={() => setWallpaper(n)} className={s.srOnly} />
                      <span className={`${s.paperThumb}${on ? ` ${s.paperOn}` : ''}`} style={{ backgroundColor: color, backgroundImage: url ? `url("${url}")` : undefined }} />
                      <span className={s.paperName}>{label}</span>
                    </label>
                  );
                })}
              </div>
              <div className={s.row}>
                <label className={`btn btn-secondary ${s.fileBtn}`}>
                  {t('dashboard.card.wallpaperUpload')}
                  <input type="file" accept="image/*" className={s.fileInput} onChange={pick('wallpaper')} disabled={busy} />
                </label>
                {wallpaperImage && <button type="button" className="btn btn-secondary" onClick={() => void image('wallpaper', null)} disabled={busy}>{t('dashboard.card.wallpaperRemove')}</button>}
              </div>
              <p className={s.hint}>{t('dashboard.card.wallpaperHint')}</p>
            </fieldset>

            <div className="field">
              <span className="label">{t('dashboard.card.logo')}</span>
              <div className={s.row}>
                {logo && <img className={s.logoThumb} src={logo} alt="" />}
                <label className={`btn btn-secondary ${s.fileBtn}`}>
                  {t('dashboard.card.logoUpload')}
                  <input type="file" accept="image/*" className={s.fileInput} onChange={pick('logo')} disabled={busy} />
                </label>
                {logo && <button type="button" className="btn btn-secondary" onClick={() => void image('logo', null)} disabled={busy}>{t('dashboard.card.logoRemove')}</button>}
              </div>
              <p className={s.hint}>{t('dashboard.card.logoHint')}</p>
            </div>

            <fieldset className={`field ${s.iconSet}`}>
              <legend className="label">{t('dashboard.card.icon')}</legend>
              <div className={s.iconGrid}>
                {STAMP_NAMES.map((n) => (
                  <label key={n} className={`${s.iconOpt}${icon === n ? ` ${s.iconOn}` : ''}`} title={t(`dashboard.card.icons.${n}`)}>
                    <input type="radio" name="stamp-icon" value={n} checked={icon === n} onChange={() => setIcon(n)} className={s.srOnly} />
                    <IlloSvg data={STAMPS[n].filled} title={t(`dashboard.card.icons.${n}`)} />
                  </label>
                ))}
                {stampImage && (
                  <label className={`${s.iconOpt}${icon === 'custom' ? ` ${s.iconOn}` : ''}`} title={t('dashboard.card.iconOwn')}>
                    <input type="radio" name="stamp-icon" value="custom" checked={icon === 'custom'} onChange={() => setIcon('custom')} className={s.srOnly} />
                    <img src={stampImage} alt={t('dashboard.card.iconOwn')} />
                  </label>
                )}
              </div>
              <div className={s.row}>
                <label className={`btn btn-secondary ${s.fileBtn}`}>
                  {t('dashboard.card.iconUpload')}
                  <input type="file" accept="image/*" className={s.fileInput} onChange={pick('stamp')} disabled={busy} />
                </label>
                {stampImage && <button type="button" className="btn btn-secondary" onClick={() => void image('stamp', null)} disabled={busy}>{t('dashboard.card.iconRemove')}</button>}
              </div>
            </fieldset>

            <button className="btn" type="submit" disabled={busy}>{t('common.save')}</button>
            {saved && <p className="success" role="status">{t('dashboard.card.saved')}</p>}
            {error && <p className="error" role="alert">{error}</p>}
          </form>
          <div className={s.previewWrap}>
            <div className={s.previewLabel}>{t('dashboard.card.preview')}</div>
            <StampCard
              businessName={shop}
              cardName={name}
              reward={reward}
              stampsRequired={total}
              stamps={Math.min(PREVIEW_STAMPS, total)}
              color={color}
              rewardLabel={t('card.rewardLabel', { reward })}
              progressLabel={t('card.progress', { stamps: Math.min(PREVIEW_STAMPS, total), total })}
              logo={logo}
              {...stampLook({ icon, stampImage, wallpaper, wallpaperImage })}
            />
          </div>
        </div>
      )}
      {!loaded && error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}
