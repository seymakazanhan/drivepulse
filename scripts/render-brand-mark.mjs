import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const root = process.cwd();
const assets = path.join(root, "assets");

const background = [0x0b, 0x0b, 0x0b];
const accent = [0xd4, 0xaf, 0x37];

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buffer) {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    c = crcTable[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const typeBuffer = Buffer.from(type);
  const body = Buffer.concat([typeBuffer, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function png(width, height, rgb) {
  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * (stride + 1);
    raw[row] = 0;
    rgb.copy(raw, row + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function fade(edge) {
  if (edge <= -0.65) {
    return 1;
  }
  if (edge >= 0.85) {
    return 0;
  }
  const t = (edge + 0.65) / 1.5;
  return 1 - t * t * (3 - 2 * t);
}

function paint(size) {
  const scale = size / 1024;
  const rings = [120, 190, 270].map((radius) => radius * scale);
  const stroke = Math.max(1.35, 12 * scale);
  const disk = Math.max(1.6, 18 * scale);
  const glow = size >= 256 ? 0.2 : 0;
  const center = (size - 1) / 2;
  const rgb = Buffer.alloc(size * size * 3);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dist = Math.hypot(x - center, y - center);
      let cover = fade(dist - disk);
      for (const radius of rings) {
        cover = Math.max(cover, fade(Math.abs(dist - radius) - stroke / 2));
        if (glow > 0) {
          const halo = Math.abs(dist - radius);
          if (halo < stroke * 2.4) {
            cover = Math.max(cover, (1 - halo / (stroke * 2.4)) * glow);
          }
        }
      }
      const index = (y * size + x) * 3;
      rgb[index] = Math.round(background[0] + (accent[0] - background[0]) * cover);
      rgb[index + 1] = Math.round(background[1] + (accent[1] - background[1]) * cover);
      rgb[index + 2] = Math.round(background[2] + (accent[2] - background[2]) * cover);
    }
  }

  return png(size, size, rgb);
}

fs.mkdirSync(assets, { recursive: true });
const mark = paint(1024);
fs.writeFileSync(path.join(assets, "icon.png"), mark);
fs.writeFileSync(path.join(assets, "adaptive-icon.png"), mark);
fs.writeFileSync(path.join(assets, "splash-icon.png"), mark);
fs.writeFileSync(path.join(assets, "favicon.png"), paint(64));
console.log("DrivePulse mark wrote icon, adaptive icon, splash, and favicon.");
