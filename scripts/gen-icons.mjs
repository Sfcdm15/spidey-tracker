// Gera os ícones PWA (192 e 512) em pixel art sem dependências externas.
// Uso: node scripts/gen-icons.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const ART = [
  '................',
  '.#............#.',
  '..#....##....#..',
  '...#..####..#...',
  '....#.####.#....',
  '.##..######..##.',
  '...##.####.##...',
  '.....######.....',
  '...##.####.##...',
  '.##..######..##.',
  '....#.####.#....',
  '...#..####..#...',
  '..#....##....#..',
  '.#............#.',
  '................',
  '................',
];

const RED = [214, 40, 40];
const DARK = [11, 11, 15];
const GREEN = [57, 255, 106];

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function makeIcon(size) {
  const grid = 20; // 16 de arte + 2 de margem de cada lado
  const cell = size / grid;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const gx = Math.floor(x / cell);
      const gy = Math.floor(y / cell);
      let color = RED;
      const border = gx === 0 || gy === 0 || gx === grid - 1 || gy === grid - 1;
      if (border) color = GREEN;
      else if (gx >= 2 && gx < 18 && gy >= 2 && gy < 18 && ART[gy - 2][gx - 2] === '#') color = DARK;
      const i = y * (size * 4 + 1) + 1 + x * 4;
      raw[i] = color[0];
      raw[i + 1] = color[1];
      raw[i + 2] = color[2];
      raw[i + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync('public/icons', { recursive: true });
for (const size of [192, 512]) {
  writeFileSync(`public/icons/icon-${size}.png`, makeIcon(size));
  console.log(`public/icons/icon-${size}.png`);
}
