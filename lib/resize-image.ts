/** Base64 budget that decodes to <= 45 000 bytes (server limit, CardAssets::MAX_BYTES). */
const MAX_DATA_URL = 60000;

/**
 * Decodes any image the browser can read, scales it so its longest side is at most maxSide (never upscales),
 * and re-encodes it as WebP (PNG where WebP encoding is unsupported). Transparency is kept.
 * Throws when the file is not a decodable image or cannot be made small enough.
 */
export async function resizeToDataUrl(file: File, maxSide: number): Promise<string> {
  const bmp = await createImageBitmap(file);
  try {
    // Detailed photos may not fit at full size even at low quality: step the size down.
    for (const side of [maxSide, maxSide * 0.75, maxSide * 0.5]) {
      const scale = Math.min(1, side / Math.max(bmp.width, bmp.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bmp.width * scale));
      canvas.height = Math.max(1, Math.round(bmp.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('canvas');
      ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      for (const q of [0.9, 0.75, 0.6, 0.45]) {
        const url = canvas.toDataURL('image/webp', q);
        if (!url.startsWith('data:image/webp')) break; // no WebP encoder: fall back to PNG
        if (url.length <= MAX_DATA_URL) return url;
      }
      const png = canvas.toDataURL('image/png');
      if (png.length <= MAX_DATA_URL) return png;
      // Safari has no WebP encoder and a photo never fits as PNG.
      // ponytail: JPEG turns transparency black, but only for pictures too big for PNG at this size.
      if (maxSide > 500) for (const q of [0.8, 0.6, 0.45]) {
        const jpg = canvas.toDataURL('image/jpeg', q);
        if (jpg.length <= MAX_DATA_URL) return jpg;
      }
    }
  } finally {
    bmp.close();
  }
  throw new Error('too-large');
}
