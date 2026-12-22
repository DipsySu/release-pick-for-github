import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(__dirname, '../public/icons');

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0; // filter none
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }

  const compressed = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function signedDistRoundedRect(px, py, cx, cy, hw, hh, r) {
  const dx = Math.abs(px - cx) - (hw - r);
  const dy = Math.abs(py - cy) - (hh - r);
  const outside = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  const inside = Math.min(Math.max(dx, dy), 0);
  return outside + inside - r;
}

function signedDistSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / (vx * vx + vy * vy || 1)));
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function blend(dst, r, g, b, a) {
  const sa = clamp01(a);
  const da = dst[3] / 255;
  const outA = sa + da * (1 - sa);
  if (outA <= 0) return;
  dst[0] = Math.round((r * sa + dst[0] * da * (1 - sa)) / outA);
  dst[1] = Math.round((g * sa + dst[1] * da * (1 - sa)) / outA);
  dst[2] = Math.round((b * sa + dst[2] * da * (1 - sa)) / outA);
  dst[3] = Math.round(outA * 255);
}

/** Draws the icon on an area of s × s pixels in the middle of the image. */
function renderIcon(size, s = size) {
  const buf = Buffer.alloc(size * size * 4);
  const margin = (size - s) / 2;
  const half = s / 2;
  const pad = s * 0.04;
  const radius = s * 0.24;
  const stroke = Math.max(1.15, s * 0.095);
  const aa = Math.max(0.75 / s, 0.008) * s;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5 - margin;
      const py = y + 0.5 - margin;
      const idx = (y * size + x) * 4;
      const pixel = [0, 0, 0, 0];

      // Rounded square background with GitHub blue-emerald subtle vertical gradient
      const dBg = signedDistRoundedRect(px, py, half, half, half - pad, half - pad, radius);
      const bgAlpha = clamp01(0.5 - dBg / Math.max(0.8, aa * 0.5));
      if (bgAlpha > 0) {
        const t = clamp01(py / s);
        const r = Math.round(15 + (11 - 15) * t + (9 * (1 - t)));
        const g = Math.round(105 + (74 - 105) * t + (40 * (1 - t)));
        const b = Math.round(218 + (175 - 218) * t + (12 * (1 - t)));
        blend(pixel, r, g, b, bgAlpha);
      }

      // Subtle inner highlight ring
      if (dBg < -0.5 && dBg > -Math.max(1.5, s * 0.045)) {
        blend(pixel, 255, 255, 255, 0.14);
      }

      // Download arrow (shaft + chevron)
      const shaftTop = s * 0.22;
      const shaftBot = s * 0.58;
      const dShaft = signedDistSegment(px, py, half, shaftTop, half, shaftBot) - stroke * 0.5;
      const dLeft = signedDistSegment(px, py, half - s * 0.18, s * 0.43, half, shaftBot + s * 0.01) - stroke * 0.5;
      const dRight = signedDistSegment(px, py, half + s * 0.18, s * 0.43, half, shaftBot + s * 0.01) - stroke * 0.5;

      // Tray base
      const trayY = s * 0.74;
      const trayL = s * 0.24;
      const trayR = s * 0.76;
      const dTray = signedDistSegment(px, py, trayL, trayY, trayR, trayY) - stroke * 0.48;
      const dTrayL = signedDistSegment(px, py, trayL, s * 0.65, trayL, trayY) - stroke * 0.48;
      const dTrayR = signedDistSegment(px, py, trayR, s * 0.65, trayR, trayY) - stroke * 0.48;

      const dFg = Math.min(dShaft, dLeft, dRight, dTray, dTrayL, dTrayR);
      const fgAlpha = clamp01(0.5 - dFg / Math.max(0.7, aa * 0.45));
      if (fgAlpha > 0) {
        blend(pixel, 255, 255, 255, fgAlpha);
      }

      // Small emerald "pick" spark dot on top-right
      const dotX = s * 0.74;
      const dotY = s * 0.26;
      const dotR = s * 0.105;
      const dDot = Math.hypot(px - dotX, py - dotY) - dotR;
      const dotAlpha = clamp01(0.5 - dDot / Math.max(0.65, aa * 0.4));
      if (dotAlpha > 0) {
        blend(pixel, 63, 224, 130, dotAlpha);
      }

      buf[idx] = pixel[0];
      buf[idx + 1] = pixel[1];
      buf[idx + 2] = pixel[2];
      buf[idx + 3] = pixel[3];
    }
  }

  return encodePNG(size, size, buf);
}

mkdirSync(outDir, { recursive: true });
// The Chrome Web Store asks for a square of 96 px with a transparent margin of 16 px on each side.
// The square covers 92 % of the area it is drawn on.
for (const [size, area] of [[16], [32], [48], [128, 96 / 0.92]]) {
  const png = renderIcon(size, area);
  writeFileSync(resolve(outDir, `icon${size}.png`), png);
  console.log(`Generated icon${size}.png (${png.length} bytes)`);
}
