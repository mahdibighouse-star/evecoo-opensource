import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { expect, it } from 'vitest';

it('the scanner decodes the QR our card page draws', () => {
  const id = 'g9xJj01QTwOccVbqV4YWEQ';
  const { modules } = QRCode.create(id, {});
  const px = 5, side = (modules.size + 8) * px;
  const d = new Uint8ClampedArray(side * side * 4).fill(255);
  for (let y = 0; y < modules.size * px; y++) for (let x = 0; x < modules.size * px; x++) {
    if (modules.get(Math.floor(y / px), Math.floor(x / px))) d.fill(0, ((y + 4 * px) * side + x + 4 * px) * 4, ((y + 4 * px) * side + x + 4 * px) * 4 + 3);
  }
  expect(jsQR(d, side, side)?.data).toBe(id);
});
