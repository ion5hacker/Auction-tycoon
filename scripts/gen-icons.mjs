// Генерирует PWA-иконки (пиксельная машина на палитре Endesga 32) без внешних зависимостей.
// Запуск: node scripts/gen-icons.mjs
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const C = { bg: [24, 20, 37], sky: [38, 43, 68], body: [228, 59, 68], glass: [44, 232, 245], tire: [90, 105, 136], hub: [192, 203, 220], coin: [254, 231, 97] };

// 16x16, ключи — цвета
const art = [
  '................',
  '................',
  '..........cc....',
  '.........cccc...',
  '.........cccc...',
  '..........cc....',
  '................',
  '....rrrrrr......',
  '...rggrggrr.....',
  '..rrggrggrrr....',
  '.rrrrrrrrrrrr...',
  '.rrrrrrrrrrrrr..',
  '.rrtttrrrtttrr..',
  '..ttHHtttHHtt...',
  '..ttHHtttHHtt...',
  '...tt.....tt....',
];
const key = { '.': null, r: C.body, g: C.glass, t: C.tire, H: C.hub, c: C.coin };

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size) {
  const margin = Math.round(size * 0.125); // безопасная зона для maskable
  const scale = Math.floor((size - margin * 2) / 16);
  const off = Math.floor((size - scale * 16) / 2);
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const ax = Math.floor((x - off) / scale), ay = Math.floor((y - off) / scale);
      let px = y < size / 2 ? C.sky : C.bg;
      if (ax >= 0 && ax < 16 && ay >= 0 && ay < 16) px = key[art[ay][ax]] ?? px;
      const i = y * (size * 4 + 1) + 1 + x * 4;
      raw[i] = px[0]; raw[i + 1] = px[1]; raw[i + 2] = px[2]; raw[i + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(new URL('../public/icons', import.meta.url), { recursive: true });
for (const s of [192, 512]) writeFileSync(new URL(`../public/icons/icon-${s}.png`, import.meta.url), png(s));
console.log('icons generated');
