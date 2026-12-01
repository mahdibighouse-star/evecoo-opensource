import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { WalletPass } from '@/components/landing/WalletPass';
import { PASS_BY_SLUG } from '@/components/landing/passes';
import { clampStamps, contrastRatio, inkOn, isRewardReady, progressRatio, shortCardId, stampsLeft, tierFor, TIER_STEPS } from '@/components/landing/passmath';

const pass = PASS_BY_SLUG.coffee;
const html = (props: Record<string, unknown>) => renderToStaticMarkup(<WalletPass pass={pass} {...props} />);

describe('progress maths', () => {
  it('clamps and computes ratio / remaining', () => {
    expect(clampStamps(12, 8)).toBe(8);
    expect(clampStamps(-3, 8)).toBe(0);
    expect(clampStamps(NaN, 8)).toBe(0);
    expect(progressRatio(3, 8)).toBeCloseTo(0.375);
    expect(progressRatio(20, 8)).toBe(1);
    expect(progressRatio(1, 0)).toBe(0);
    expect(stampsLeft(6, 8)).toBe(2);
    expect(stampsLeft(9, 8)).toBe(0);
  });
  it('reward ready only on the last stamp', () => {
    expect(isRewardReady(7, 8)).toBe(false);
    expect(isRewardReady(8, 8)).toBe(true);
    expect(isRewardReady(0, 0)).toBe(false);
  });
});

describe('tiers', () => {
  it('switch exactly at the thresholds', () => {
    expect(TIER_STEPS.map((s) => s.min)).toEqual([0, 3, 10, 25]);
    expect(tierFor(0)).toBe('new');
    expect(tierFor(2)).toBe('new');
    expect(tierFor(3)).toBe('bronze');
    expect(tierFor(9)).toBe('bronze');
    expect(tierFor(10)).toBe('silver');
    expect(tierFor(24)).toBe('silver');
    expect(tierFor(25)).toBe('gold');
    expect(tierFor(400)).toBe('gold');
  });
});

describe('helpers', () => {
  it('shortCardId is stable, uppercase, 4-4', () => {
    expect(shortCardId('ab12-cd34-ef')).toBe('AB12-CD34');
    expect(shortCardId('x')).toBe('X000-0000');
  });
  it('inkOn picks the readable ink for any brand colour', () => {
    for (const c of ['#6D3BF5', '#F4B9CD', '#E8B21A', '#111111', '#7A1424']) expect(contrastRatio(inkOn(c), c), c).toBeGreaterThanOrEqual(4.5);
  });
});

describe('WalletPass v2', () => {
  it('renders the original pass with no v2 props (no wrappers, front QR kept)', () => {
    const h = html({});
    expect(h).not.toContain('wp-tilt');
    expect(h).not.toContain('wp-back');
    expect(h).toContain('wp-qr');
  });
  it('rich: group role, back face present, front active by default', () => {
    const h = html({ rich: true });
    expect(h).toContain('role="group"');
    expect(h).toContain('data-flipped="false"');
    expect(h).toContain('wp-back');
    expect(h).toContain('aria-live="polite"');
    expect(h).toContain('role="progressbar"');
  });
  it('flip toggles which face is inert / hidden from assistive tech', () => {
    const front = html({ rich: true, flipped: false });
    const back = html({ rich: true, flipped: true });
    expect(front).toContain('data-flipped="false"');
    expect(back).toContain('data-flipped="true"');
    // the face that is not showing is inert + aria-hidden
    expect(front.match(/class="wp wp-back"[^>]*inert/)).toBeTruthy();
    expect(back.match(/class="wp wp-front[^"]*"[^>]*inert/)).toBeTruthy();
    expect(back.match(/class="wp wp-back"[^>]*inert/)).toBeFalsy();
    // keyboard path: real buttons on both faces
    expect(front).toContain('wp-flipbtn');
    expect(back).toContain('wp-backbtn');
  });
  it('flip=false keeps the QR on the front and has no back', () => {
    const h = html({ rich: true, flip: false });
    expect(h).not.toContain('wp-back');
    expect(h).toContain('wp-qr');
  });
  it('shows "plus que N" and switches to reward ready on the last stamp', () => {
    const mid = html({ progress: true, filled: 6, required: 8 });
    expect(mid).toContain('wallet.remaining');
    expect(mid).toContain('stroke-dasharray="75.00 100"');
    const ready = html({ progress: true, filled: 8, required: 8 });
    expect(ready).toContain('wp-ready');
    expect(ready).toContain('is-ready');
    expect(html({ progress: true, filled: 7, required: 8 })).not.toContain('wp-ready');
  });
  it('tier badge follows visits; streak follows visitsThisMonth', () => {
    expect(html({ tier: true, visits: 30 })).toContain('tier-gold');
    expect(html({ tier: true, visits: 1 })).toContain('tier-new');
    expect(html({ streak: true, visitsThisMonth: 3 })).toContain('wp-streak');
    expect(html({ streak: true, visitsThisMonth: 0 })).not.toContain('wp-streak');
  });
  it('back face hides address/hours/validity when null, shows real QR svg', () => {
    const h = html({ rich: true, flipped: true, cardId: 'abcd1234', qrSvg: '<svg id="real-qr"></svg>', back: { address: null, hours: null, expires: null } });
    expect(h).toContain('real-qr');
    expect(h).toContain('ABCD-1234');
    expect(h).not.toContain('wallet.back.address');
    expect(h).not.toContain('wallet.back.hours');
    expect(h).not.toContain('wallet.back.validity');
    expect(html({ rich: true, flipped: true })).toContain('wallet.back.address');
  });
});
