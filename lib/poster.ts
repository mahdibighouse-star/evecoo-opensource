import QRCode from 'qrcode';

export type PosterLayout = 'classic' | 'cafe' | 'minimal';
export type PosterSize = 'A5' | 'A4';

/** 300 dpi-equivalent pixel sizes (portrait). Both are 1:sqrt(2). */
export const POSTER_PX: Record<PosterSize, [number, number]> = { A5: [1748, 2480], A4: [2480, 3508] };

export type PosterText = {
  headline1: string;
  headline2: string;
  sub: string;
  scan: string;
  apple: string;
  google: string;
  powered: string;
};

export type PosterOptions = {
  layout: PosterLayout;
  businessName: string;
  color: string;
  url: string;
  text: PosterText;
  /** CSS font-family list used for all text. */
  fontFamily: string;
  /** Background for the 'cafe' layout. */
  cafeImage?: CanvasImageSource | null;
};

// Design space: 1000 units wide, ~1414 tall (the real height follows the canvas); everything scales with canvas.width / 1000.
const W = 1000;
const INK = '#0B1222';

export function normalizeHex(c: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(c.trim());
  return m ? '#' + m[1].toLowerCase() : '#6d3bf5';
}

function rgb(hex: string): [number, number, number] {
  const h = normalizeHex(hex).slice(1);
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function luminance(hex: string): number {
  const f = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = rgb(hex).map(f);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Text colour (white or ink) that reads on the given background. */
export function readableOn(bg: string): string {
  return luminance(bg) > 0.4 ? INK : '#ffffff';
}

export function mix(hex: string, other: string, amount: number): string {
  const a = rgb(hex);
  const b = rgb(other);
  const m = a.map((v, i) => Math.round(v + (b[i] - v) * amount));
  return '#' + m.map((v) => v.toString(16).padStart(2, '0')).join('');
}

/** Darkens a colour until it has at least 3:1 contrast on white (for text on the minimal layout). */
export function onWhite(hex: string): string {
  let c = normalizeHex(hex);
  for (let i = 0; i < 12 && 1.05 / (luminance(c) + 0.05) < 3.2; i++) c = mix(c, '#000000', 0.15);
  return c;
}

/** "Un café offert" -> "un café offert" (keeps acronyms like "TV" or "XL"). */
export function lowerFirst(s: string): string {
  const t = s.trim();
  if (t.length > 1 && t[0] !== t[0].toLowerCase() && t[1] === t[1].toLowerCase() && /\p{L}/u.test(t[1])) return t[0].toLowerCase() + t.slice(1);
  return t;
}

export function qrMatrix(text: string): { size: number; get: (x: number, y: number) => boolean } {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M' });
  return { size: modules.size, get: (x, y) => !!modules.get(x, y) };
}

/** Standalone SVG document string for an illustration, rasterizable through an <img>. */
export function illoToSvgDataUrl(data: { viewBox: string; body: string }, widthPx: number): string {
  const [, , vw, vh] = data.viewBox.split(/\s+/).map(Number);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${data.viewBox}" width="${widthPx}" height="${Math.round((widthPx * vh) / vw)}">${data.body}</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number, k: number): string[] {
  maxW *= k;
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? cur + ' ' + w : w;
    if (cur && ctx.measureText(next).width > maxW) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

function fit(ctx: CanvasRenderingContext2D, text: string, maxW: number, k: number): string {
  maxW *= k;
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t.trimEnd() + '…';
}

function font(weight: number, size: number, family: string) {
  return `${weight} ${size}px ${family}`;
}

function drawQr(ctx: CanvasRenderingContext2D, url: string, cx: number, top: number, targetUnits: number, k: number, ink: string, tileFill: string | null, tileRadius: number, accent: string | null) {
  const qr = qrMatrix(url);
  const quiet = 4;
  const cells = qr.size + quiet * 2;
  const mod = Math.max(1, Math.floor((targetUnits * k) / cells));
  const tile = mod * cells;
  const x0 = Math.round(cx * k - tile / 2);
  const y0 = Math.round(top * k);
  if (tileFill) {
    ctx.save();
    ctx.shadowColor = 'rgba(11,18,34,.35)';
    ctx.shadowBlur = 40 * k;
    ctx.shadowOffsetY = 14 * k;
    ctx.fillStyle = tileFill;
    rr(ctx, x0, y0, tile, tile, tileRadius * k);
    ctx.fill();
    ctx.restore();
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x0, y0, tile, tile);
  }
  ctx.fillStyle = ink;
  const qx = x0 + quiet * mod;
  const qy = y0 + quiet * mod;
  for (let y = 0; y < qr.size; y++) for (let x = 0; x < qr.size; x++) if (qr.get(x, y)) ctx.fillRect(qx + x * mod, qy + y * mod, mod, mod);
  if (accent) {
    // Corner brackets sit inside the quiet zone, outside the symbol, so they never touch a module.
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(2, mod * 0.5);
    ctx.lineCap = 'round';
    const inset = mod * 1.2;
    const L = mod * 2;
    const corner = (px: number, py: number, dx: number, dy: number) => {
      ctx.beginPath();
      ctx.moveTo(px + dx * L, py);
      ctx.lineTo(px, py);
      ctx.lineTo(px, py + dy * L);
      ctx.stroke();
    };
    corner(x0 + inset, y0 + inset, 1, 1);
    corner(x0 + tile - inset, y0 + inset, -1, 1);
    corner(x0 + inset, y0 + tile - inset, 1, -1);
    corner(x0 + tile - inset, y0 + tile - inset, -1, -1);
  }
  return { bottom: (y0 + tile) / k, tile: tile / k };
}

function pill(ctx: CanvasRenderingContext2D, label: string, cx: number, cy: number, k: number, o: { size: number; weight: number; family: string; bg: string | null; fg: string; stroke?: string; padX: number; padY: number }) {
  ctx.font = font(o.weight, o.size * k, o.family);
  const tw = ctx.measureText(label).width;
  const w = tw + o.padX * 2 * k;
  const h = (o.size + o.padY * 2) * k;
  const x = cx * k - w / 2;
  const y = cy * k - h / 2;
  rr(ctx, x, y, w, h, h / 2);
  if (o.bg) {
    ctx.fillStyle = o.bg;
    ctx.fill();
  }
  if (o.stroke) {
    ctx.strokeStyle = o.stroke;
    ctx.lineWidth = 3 * k;
    ctx.stroke();
  }
  ctx.fillStyle = o.fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx * k, cy * k + o.size * 0.04 * k);
  return w / k;
}

/** Aspect ratio (height / width) of the paper formats, used for the preview canvas. */
export const POSTER_RATIO = 210 / 148;

/** Draws the whole poster on `canvas` using its current width and height (portrait, about 1:1.414). */
export function drawPoster(canvas: HTMLCanvasElement, o: PosterOptions): void {
  const width = canvas.width;
  const k = width / W;
  const H = canvas.height / k;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const fam = o.fontFamily;
  const color = normalizeHex(o.color);
  const minimal = o.layout === 'minimal';
  const cafe = o.layout === 'cafe';

  ctx.save();
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // ---- background ----
  let fg = readableOn(color);
  let accent = color;
  if (minimal) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, canvas.width, 22 * k);
    fg = INK;
    accent = onWhite(color);
  } else if (cafe) {
    ctx.fillStyle = '#0B1F44';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const img = o.cafeImage as (CanvasImageSource & { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number }) | null | undefined;
    if (img) {
      const iw = img.naturalWidth || (img.width as number) || 300;
      const ih = img.naturalHeight || (img.height as number) || 400;
      const s = Math.max(canvas.width / iw, canvas.height / ih);
      const dw = iw * s;
      const dh = ih * s;
      ctx.drawImage(img, (canvas.width - dw) / 2, canvas.height - dh, dw, dh);
    }
    const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
    g.addColorStop(0, 'rgba(11,31,68,.55)');
    g.addColorStop(0.42, 'rgba(11,31,68,.12)');
    g.addColorStop(0.7, 'rgba(11,31,68,0)');
    g.addColorStop(1, 'rgba(11,31,68,.45)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    fg = '#ffffff';
  } else {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // soft light from the top right, shade at the bottom, and a stamp-ring motif
    const rg = ctx.createRadialGradient(W * 0.9 * k, 0, 0, W * 0.9 * k, 0, 900 * k);
    rg.addColorStop(0, 'rgba(255,255,255,.22)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const lg = ctx.createLinearGradient(0, 0.55 * canvas.height, 0, canvas.height);
    lg.addColorStop(0, 'rgba(0,0,0,0)');
    lg.addColorStop(1, 'rgba(0,0,0,.28)');
    ctx.fillStyle = lg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = fg === '#ffffff' ? 'rgba(255,255,255,.12)' : 'rgba(11,18,34,.10)';
    ctx.lineWidth = 3 * k;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(1010 * k, 150 * k, (170 + i * 95) * k, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // ---- business bar ----
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const barH = 84;
  const barX = 64;
  const barY = minimal ? 76 : 64;
  ctx.font = font(700, 36 * k, fam);
  const name = fit(ctx, o.businessName, 620, k);
  const nameW = ctx.measureText(name).width / k;
  const barW = barH + nameW + 40;
  rr(ctx, barX * k, barY * k, barW * k, barH * k, (barH / 2) * k);
  if (minimal) {
    ctx.fillStyle = mix(color, '#ffffff', 0.88);
    ctx.fill();
  } else {
    ctx.fillStyle = cafe ? 'rgba(11,31,68,.55)' : fg === '#ffffff' ? 'rgba(255,255,255,.16)' : 'rgba(11,18,34,.10)';
    ctx.fill();
    ctx.strokeStyle = fg === '#ffffff' ? 'rgba(255,255,255,.28)' : 'rgba(11,18,34,.18)';
    ctx.lineWidth = 2 * k;
    ctx.stroke();
  }
  // initial in a disc
  const disc = barH - 16;
  ctx.beginPath();
  ctx.arc((barX + 8 + disc / 2) * k, (barY + barH / 2) * k, (disc / 2) * k, 0, Math.PI * 2);
  ctx.fillStyle = minimal ? color : '#ffffff';
  ctx.fill();
  ctx.fillStyle = minimal ? readableOn(color) : onWhite(color);
  ctx.font = font(700, 40 * k, fam);
  ctx.textAlign = 'center';
  ctx.fillText((o.businessName.trim()[0] ?? '·').toUpperCase(), (barX + 8 + disc / 2) * k, (barY + barH / 2 + 2) * k);
  ctx.textAlign = 'left';
  ctx.fillStyle = minimal ? INK : cafe ? '#ffffff' : fg;
  ctx.font = font(700, 36 * k, fam);
  ctx.fillText(name, (barX + barH + 4) * k, (barY + barH / 2 + 2) * k);

  // ---- headline ----
  const headMax = 872;
  let hs = 96;
  let l1: string[] = [];
  let l2: string[] = [];
  for (; hs >= 52; hs -= 4) {
    ctx.font = font(700, hs * k, fam);
    l1 = wrap(ctx, o.text.headline1, headMax, k);
    l2 = wrap(ctx, o.text.headline2, headMax, k);
    if (l1.length + l2.length <= 3) break;
  }
  const lh = hs * 1.06;
  let y = (minimal ? 240 : 228) + hs * 0.5;
  ctx.textAlign = 'left';
  ctx.font = font(700, hs * k, fam);
  const hl1 = minimal ? INK : cafe ? '#ffffff' : fg;
  const hl2 = minimal ? accent : cafe ? '#ffffff' : fg;
  ctx.fillStyle = hl1;
  if (cafe) {
    ctx.shadowColor = 'rgba(11,31,68,.45)';
    ctx.shadowBlur = 18 * k;
  }
  for (const l of l1) {
    ctx.fillText(l, 64 * k, y * k);
    y += lh;
  }
  ctx.fillStyle = hl2;
  for (const l of l2) {
    if (!minimal && !cafe && fg === '#ffffff') ctx.globalAlpha = 0.94;
    ctx.fillText(l, 64 * k, y * k);
    ctx.globalAlpha = 1;
    y += lh;
  }
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'transparent';
  y += 6;

  // ---- subtitle ----
  ctx.font = font(500, 32 * k, fam);
  ctx.fillStyle = minimal ? 'rgba(11,18,34,.72)' : fg === '#ffffff' ? 'rgba(255,255,255,.9)' : 'rgba(11,18,34,.78)';
  const subLines = wrap(ctx, o.text.sub, 872, k).slice(0, 3);
  for (const l of subLines) {
    y += 44;
    ctx.fillText(l, 64 * k, (y - 12) * k);
  }
  const subBottom = y + 6;

  // ---- QR block: as large as the space between the text and the footer allows ----
  const footTop = H - 215;
  const ctaH = 92;
  const region = footTop - subBottom - ctaH / 2 - 30;
  const tileTarget = Math.max(380, Math.min(minimal ? 660 : 620, region - 20));
  const tileTop = Math.min(footTop - tileTarget - 8, Math.max(subBottom + ctaH / 2 + 30, subBottom + ctaH / 2 + 30 + (region - tileTarget) / 2));
  const qrInk = INK;
  const res = drawQr(ctx, o.url, W / 2, tileTop, tileTarget, k, qrInk, minimal ? null : '#ffffff', 56, minimal ? null : accent);
  if (minimal) {
    // thin frame around the code, coloured with the brand
    ctx.strokeStyle = accent;
    ctx.lineWidth = 6 * k;
    const pad = 14;
    rr(ctx, (W / 2 - res.tile / 2 - pad) * k, (tileTop - pad) * k, (res.tile + pad * 2) * k, (res.tile + pad * 2) * k, 44 * k);
    ctx.stroke();
  }
  // CTA pill overlapping the tile's top edge
  const ctaBg = minimal ? accent : cafe ? color : '#ffffff';
  const ctaFg = minimal ? readableOn(accent) : cafe ? readableOn(color) : onWhite(color);
  const ctaY = tileTop - (minimal ? 14 : 0);
  const pw = pill(ctx, o.text.scan, W / 2 - 22, ctaY, k, { size: 40, weight: 700, family: fam, bg: ctaBg, fg: ctaFg, padX: 46, padY: 22 });
  // arrow
  ctx.strokeStyle = ctaFg;
  ctx.lineWidth = 5 * k;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const ax = (W / 2 - 22 + pw / 2 - 26) * k;
  const ay = ctaY * k;
  ctx.beginPath();
  ctx.moveTo(ax, ay - 12 * k);
  ctx.lineTo(ax, ay + 12 * k);
  ctx.moveTo(ax - 10 * k, ay + 3 * k);
  ctx.lineTo(ax, ay + 13 * k);
  ctx.lineTo(ax + 10 * k, ay + 3 * k);
  ctx.stroke();

  // ---- footer: wallet pills + powered by ----
  const py = H - 150;
  const pillStyle = minimal
    ? { bg: null as string | null, fg: INK, stroke: accent }
    : { bg: 'rgba(255,255,255,.94)', fg: INK, stroke: undefined };
  const wA = measurePill(ctx, o.text.apple, k, fam);
  const wG = measurePill(ctx, o.text.google, k, fam);
  const gap = 24;
  const startX = W / 2 - (wA + wG + gap) / 2;
  pill(ctx, o.text.apple, startX + wA / 2, py, k, { size: 34, weight: 700, family: fam, padX: 36, padY: 18, ...pillStyle });
  pill(ctx, o.text.google, startX + wA + gap + wG / 2, py, k, { size: 34, weight: 700, family: fam, padX: 36, padY: 18, ...pillStyle });
  ctx.font = font(700, 30 * k, fam);
  ctx.textAlign = 'center';
  ctx.fillStyle = minimal ? 'rgba(11,18,34,.6)' : fg === '#ffffff' ? 'rgba(255,255,255,.9)' : 'rgba(11,18,34,.7)';
  ctx.fillText(o.text.powered, (W / 2 + 16) * k, (H - 64) * k);
  // tiny brand mark left of the "powered" text
  const pwTxt = ctx.measureText(o.text.powered).width / k;
  const mx = W / 2 + 16 - pwTxt / 2 - 30;
  rr(ctx, mx * k - 11 * k, (H - 64) * k - 11 * k, 22 * k, 22 * k, 7 * k);
  ctx.fillStyle = minimal ? accent : '#6d3bf5';
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.6 * k;
  ctx.beginPath();
  ctx.moveTo(mx * k - 5 * k, (H - 64) * k);
  ctx.lineTo(mx * k - 1 * k, (H - 64) * k + 4 * k);
  ctx.lineTo(mx * k + 5.5 * k, (H - 64) * k - 4 * k);
  ctx.stroke();
  ctx.restore();
}

function measurePill(ctx: CanvasRenderingContext2D, label: string, k: number, family: string): number {
  ctx.font = font(700, 34 * k, family);
  return ctx.measureText(label).width / k + 72;
}
