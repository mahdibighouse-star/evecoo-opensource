'use client';

import { IlloSvg } from '@/components/illustration/IlloSvg';
import { scenesLockscreenWallpaperBlue } from '@/components/illustration/illo-data';
import type { PassDef } from '@/components/landing/passes';

/** A cropped lock screen with one notification: the first win-back message, in the colours of the generated card. */
export function LockMini({ pass, shop, title, body, when, label, streaming }: { pass: PassDef; shop: string; title: string; body: string; when: string; label: string; streaming?: boolean }) {
  return (
    <div className="v2-lock" role="img" aria-label={label}>
      <IlloSvg data={scenesLockscreenWallpaperBlue} className="v2-lock-wall" preserveAspectRatio="xMidYMin slice" />
      <span className="v2-lock-island" />
      <div className="v2-lock-time" aria-hidden="true"><small>9:41</small></div>
      <div className="v2-notif" aria-hidden="true">
        <span className="v2-notif-app" style={{ background: pass.bg }}><IlloSvg data={pass.mark} className="v2-notif-mark" /></span>
        <div className="v2-notif-tx">
          <b><span>{shop}</span><em>{when}</em></b>
          <strong>{title}</strong>
          <p>{body}{streaming && <i className="v2-caret" />}</p>
        </div>
      </div>
    </div>
  );
}
