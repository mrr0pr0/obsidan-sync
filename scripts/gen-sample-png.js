// Generates samples/vault/assets/pixel-art.png — a small pixel-art diamond
// so the demo vault has a real image embed. No dependencies (node:zlib).
"use strict";

const zlib = require("node:zlib");
const fs = require("node:fs");
const path = require("node:path");

const W = 64;
const H = 64;

// RGBA pixel buffer — transparent background, indigo diamond.
const buf = new Uint8Array(W * H * 4);
function set(x, y, r, g, b, a) {
  const i = (y * W + x) * 4;
  buf[i] = r;
  buf[i + 1] = g;
  buf[i + 2] = b;
  buf[i + 3] = a;
}

const cx = 31;
const cy = 31;
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const d = Math.abs(x - cx) + Math.abs(y - cy); // diamond distance
    if (d <= 24) {
      // 3-color dithered shading for a bit of depth
      if (d <= 8) set(x, y, 199, 210, 254, 255);
      else if (d <= 16) set(x, y, 129, 140, 248, 255);
      else set(x, y, 79, 70, 229, 255);
    } else if (d === 25) {
      set(x, y, 30, 27, 75, 255); // dark outline
    }
  }
}

// Encode PNG (8-bit RGBA, filter 0 per row).
function crc32(data) {
  let c = 0xffffffff;
  for (const b of data) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const t = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crc]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // color type RGBA
ihdr[10] = 0;
ihdr[11] = 0;
ihdr[12] = 0;

const raw = Buffer.alloc(H * (1 + W * 4));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 4)] = 0; // filter: none
  raw.set(buf.subarray(y * W * 4, (y + 1) * W * 4), y * (1 + W * 4) + 1);
}

const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", ihdr),
  chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);

const out = path.join(__dirname, "..", "samples", "vault", "assets", "pixel-art.png");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, png);
console.log(`wrote ${out} (${png.length} bytes)`);
