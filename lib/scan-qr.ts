import jsQR from 'jsqr';

/** Longest side the frame is scaled to before decoding: enough for a phone-screen QR, quick on old phones. */
const SIDE = 640;

/**
 * Reads a QR code from the current video frame; null when none is visible. Decodes in JavaScript because iPhones (and
 * Firefox) have no BarcodeDetector.
 */
export function readQr(video: HTMLVideoElement, canvas: HTMLCanvasElement): string | null {
  const w = video.videoWidth, h = video.videoHeight;
  if (!w || !h) return null; // no frame yet
  const k = Math.min(1, SIDE / Math.max(w, h));
  canvas.width = Math.round(w * k);
  canvas.height = Math.round(h * k);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('canvas');
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(data, canvas.width, canvas.height)?.data || null;
}
