// Выбранные варианты (art/picks.json) → src/assets/sprites.json, плюс листы для просмотра:
// art/picks.png — выбранное, art/candidates.png — все варианты с номерами рядов. `npm run art:build`.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { ART, blank, bodyToTint, dropOrphans, fromRows, readPng, resizeNearest, toRows, upscale, writePng } from './lib.mjs';
import { allAssets } from './prompts.mjs';
import { HANDMADE, HANDMADE_PALETTE, lobbyFloor } from './handmade.mjs';

const ROOT = new URL('../../art/', import.meta.url).pathname;
const SPRITES = new URL('../../src/assets/sprites.json', import.meta.url).pathname;
const picks = JSON.parse(readFileSync(`${ROOT}picks.json`, 'utf8'));
const manifest = JSON.parse(readFileSync(SPRITES, 'utf8'));

// Символы арта → hex (символы интерфейса — имена цветов темы — не трогаем).
for (const [ch, hex] of Object.entries(ART)) {
  if (manifest.palette[ch] && manifest.palette[ch] !== hex) throw new Error(`символ ${ch} уже занят: ${manifest.palette[ch]}`);
  manifest.palette[ch] = hex;
}

// Символы ручных спрайтов, которые перекрашиваются кодом (кузов машины).
for (const [ch, hex] of Object.entries(HANDMADE_PALETTE)) {
  if (manifest.palette[ch] && manifest.palette[ch] !== hex) throw new Error(`символ ${ch} уже занят: ${manifest.palette[ch]}`);
  manifest.palette[ch] = hex;
}

const assets = allAssets();
let n = 0;
for (const a of assets) {
  const pick = picks[a.id];
  if (pick === undefined) continue;
  const png = readPng(`${ROOT}candidates/${a.id}/${pick}.png`);
  const fit = png.width === a.w && png.height === a.h ? png : resizeNearest(png, a.w, a.h);
  const rows = a.w <= 64 && !a.id.startsWith('hall_') && !a.id.startsWith('office_') ? dropOrphans(toRows(fit)) : toRows(fit);
  // Машины: кузов перекрашивается кодом в цвет лота.
  // Стена лобби в игру не идёт сама — она верх фона `office_building`, пол к ней дорисовывается (handmade.mjs).
  if (a.id === 'office_building_wall') {
    manifest.sprites.office_building = { rows: [...rows, ...lobbyFloor(rows)] };
    delete manifest.sprites[a.id];
    n++;
    continue;
  }
  manifest.sprites[a.id] = { rows: a.id.startsWith('car_') ? bodyToTint(rows) : rows };
  n++;
}
for (const [id, rows] of Object.entries(HANDMADE)) {
  if (picks[id] !== undefined) continue; // есть выбранный сгенерированный — заглушка не нужна
  if (!rows.every((r) => r.length === rows[0].length)) throw new Error(`${id}: строки разной длины`);
  manifest.sprites[id] = { rows };
  n++;
}
writeFileSync(SPRITES, JSON.stringify(manifest, null, 2) + '\n');
console.log(`sprites.json: ${n} спрайтов (art/picks.json и handmade.mjs)`);

// ---------- листы для просмотра ----------
const K = 4;
const CELL = 32 * K + 6;
const BG = [38, 43, 68, 255];
function sheet(cells, cols) {
  const rows = Math.ceil(cells.length / cols);
  const out = blank(cols * CELL, rows * CELL);
  for (let i = 0; i < out.data.length; i += 4) out.data.set(BG, i);
  cells.forEach((png, i) => {
    if (!png) return;
    const u = upscale(png, K);
    const ox = (i % cols) * CELL + 3;
    const oy = Math.floor(i / cols) * CELL + 3;
    for (let y = 0; y < u.height; y++)
      for (let x = 0; x < u.width; x++) {
        const s = (y * u.width + x) * 4;
        if (u.data[s + 3] > 0) out.data.set(u.data.subarray(s, s + 4), ((oy + y) * out.width + ox + x) * 4);
      }
  });
  return out;
}
const themed = manifest.palette;
// В листы просмотра — только мелкий арт (портреты, мебель ≤ 32×32): клетка листа на него рассчитана; фоны, баннеры и машины
// крупнее клетки и смотрятся по своим файлам в art/candidates/<id>/.
const small = assets.filter((a) => a.w <= 32 && a.h <= 32);
writePng(`${ROOT}picks.png`, sheet(small.filter((a) => manifest.sprites[a.id]).map((a) => fromRows(manifest.sprites[a.id].rows, themed)), 7));
const listed = small.filter((a) => existsSync(`${ROOT}candidates/${a.id}`));
const cells = listed.flatMap((a) => {
  const files = readdirSync(`${ROOT}candidates/${a.id}`).filter((f) => f.endsWith('.png')).sort();
  return [...files.map((f) => readPng(`${ROOT}candidates/${a.id}/${f}`)), ...Array(4 - files.length).fill(null)];
});
writePng(`${ROOT}candidates.png`, sheet(cells, 4));
console.log('ряды candidates.png:', listed.map((a, i) => `${i + 1}:${a.id}`).join(' '));
