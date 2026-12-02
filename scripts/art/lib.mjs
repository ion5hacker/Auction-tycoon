// Общее для конвейера арта: палитра Endesga 32, PNG, клиент Retro Diffusion, перевод картинки в строки спрайта.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { PNG } from 'pngjs';

/**
 * Палитра арта — Endesga 32 (12 цветов интерфейса — её часть). Символ → hex: так спрайт пишется в sprites.json.
 * Цвета арта не зависят от темы оформления: лицо в «Светлой бумаге» остаётся лицом.
 */
export const ART = {
  0: '#be4a2f', 1: '#d77643', 2: '#ead4aa', 3: '#e4a672', 4: '#b86f50', 5: '#733e39', 6: '#3e2731', 7: '#a22633',
  8: '#e43b44', 9: '#f77622', A: '#feae34', B: '#fee761', C: '#63c74d', D: '#3e8948', E: '#265c42', F: '#193c3e',
  G: '#124e89', H: '#0099db', I: '#2ce8f5', J: '#ffffff', K: '#c0cbdc', L: '#8b9bb4', M: '#5a6988', N: '#3a4466',
  O: '#262b44', P: '#181425', Q: '#ff0044', R: '#68386c', S: '#b55088', T: '#f6757a', U: '#e8b796', V: '#c28569',
};
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const ENTRIES = Object.entries(ART).map(([ch, hex]) => [ch, rgb(hex)]);

export const readPng = (path) => PNG.sync.read(readFileSync(path));
export const decodePng = (buf) => PNG.sync.read(buf);
export const encodePng = (png) => PNG.sync.write(png);
export function writePng(path, png) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, PNG.sync.write(png));
}
export function blank(w, h) {
  const png = new PNG({ width: w, height: h });
  png.data.fill(0);
  return png;
}

/** Прозрачность → сплошной фон (RGB без альфы — так генератор принимает `input_image` и референсы). */
export function flatten(png, bg = [38, 43, 68]) {
  const out = blank(png.width, png.height);
  for (let i = 0; i < png.data.length; i += 4) {
    const a = png.data[i + 3] / 255;
    out.data.set([0, 1, 2].map((c) => Math.round(png.data[i + c] * a + bg[c] * (1 - a))).concat(255), i);
  }
  return out;
}

/** Палитра картинкой 32×1 — для `input_palette`: генератор берёт только эти цвета. */
export function palettePng() {
  const png = blank(ENTRIES.length, 1);
  ENTRIES.forEach(([, [r, g, b]], i) => png.data.set([r, g, b, 255], i * 4));
  return PNG.sync.write(png);
}

/** Ближайший цвет палитры (взвешенное RGB — близко к восприятию и без зависимостей). */
export function nearest(r, g, b) {
  let best = '0';
  let bd = Infinity;
  for (const [ch, [pr, pg, pb]] of ENTRIES) {
    const rm = (r + pr) / 2;
    const d = (2 + rm / 256) * (r - pr) ** 2 + 4 * (g - pg) ** 2 + (2 + (255 - rm) / 256) * (b - pb) ** 2;
    if (d < bd) ((bd = d), (best = ch));
  }
  return best;
}

/** PNG → строки спрайта: прозрачное — '.', остальное — ближайший цвет палитры. */
export function toRows(png) {
  const rows = [];
  for (let y = 0; y < png.height; y++) {
    let row = '';
    for (let x = 0; x < png.width; x++) {
      const i = (y * png.width + x) * 4;
      row += png.data[i + 3] < 128 ? '.' : nearest(png.data[i], png.data[i + 1], png.data[i + 2]);
    }
    rows.push(row);
  }
  return rows;
}

/** Строки спрайта → PNG (символы интерфейса берутся из `themed`, имя цвета → hex). */
export function fromRows(rows, themed = {}) {
  const png = blank(rows[0].length, rows.length);
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      const hex = ART[ch] ?? themed[ch];
      if (!hex || ch === '.') return;
      png.data.set([...rgb(hex), 255], (y * png.width + x) * 4);
    }),
  );
  return png;
}

/** Увеличение ближайшим соседом (для просмотра и витрины). */
export function upscale(png, k) {
  const out = blank(png.width * k, png.height * k);
  for (let y = 0; y < out.height; y++)
    for (let x = 0; x < out.width; x++) {
      const s = (Math.floor(y / k) * png.width + Math.floor(x / k)) * 4;
      out.data.set(png.data.subarray(s, s + 4), (y * out.width + x) * 4);
    }
  return out;
}

/** Кадрирование и уменьшение ближайшим соседом до w×h (для картинок, которые генератор отдал крупнее). */
export function resizeNearest(png, w, h) {
  const out = blank(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const s = (Math.floor(((y + 0.5) * png.height) / h) * png.width + Math.floor(((x + 0.5) * png.width) / w)) * 4;
      out.data.set(png.data.subarray(s, s + 4), (y * w + x) * 4);
    }
  return out;
}

/** Одиночные непрозрачные пиксели без соседей — мусор после удаления фона. */
export function dropOrphans(rows) {
  const at = (x, y) => rows[y]?.[x] ?? '.';
  return rows.map((row, y) =>
    [...row].map((ch, x) => (ch !== '.' && [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)].every((c) => c === '.') ? '.' : ch)).join(''),
  );
}

/**
 * Кузов машины → символы перекраски (y блик, z основной, q тень). Кузов — связная область светло-серых пикселей,
 * растущая от основного цвета K: диски колёс (серые, но за чёрной шиной) и стёкла не попадают и остаются как есть.
 */
export function bodyToTint(rows) {
  const MAP = { J: 'y', K: 'z', L: 'q', M: 'q' };
  const grid = rows.map((r) => [...r]);
  const seen = new Set();
  const stack = [];
  grid.forEach((r, y) => r.forEach((c, x) => c === 'K' && stack.push([x, y])));
  while (stack.length) {
    const [x, y] = stack.pop();
    const key = `${x},${y}`;
    if (seen.has(key) || !(grid[y]?.[x] in MAP)) continue;
    seen.add(key);
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  for (const key of seen) {
    const [x, y] = key.split(',').map(Number);
    grid[y][x] = MAP[grid[y][x]];
  }
  return grid.map((r) => r.join(''));
}

// ---------- Retro Diffusion ----------

const API = 'https://api.retrodiffusion.ai/v2';
// Ключ: локально — переменная RD_API_KEY; в облачной сессии его подставляет прокси (значение здесь — заглушка).
const KEY = process.env.RD_API_KEY ?? 'proxy-injected';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(path, body, idem) {
  const headers = { 'X-RD-Token': KEY, 'Content-Type': 'application/json' };
  if (idem) headers['Idempotency-Key'] = idem;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(API + path, body ? { method: 'POST', headers, body: JSON.stringify(body) } : { headers });
    const json = await res.json().catch(() => ({}));
    if (res.ok) return json;
    const retry = res.status === 429 || res.status >= 502;
    if (!retry || attempt >= 4) throw new Error(`RD ${path} ${res.status}: ${JSON.stringify(json.error ?? json)}`);
    await sleep(Number(res.headers.get('retry-after') ?? 0) * 1000 || 5000 * (attempt + 1));
  }
}

export const balance = () => call('/inferences/credits');

/**
 * Генерация: одинаковые входы дают тот же ключ идемпотентности — повторный запуск после сбоя не платит дважды.
 * Возвращает PNG-буферы и цену.
 */
export async function generate(req, { dryRun = false } = {}) {
  const body = { input_palette: palettePng().toString('base64'), ...req };
  if (dryRun) return call('/inferences', { ...body, check_cost: true });
  const idem = createHash('sha256').update(JSON.stringify(body)).digest('hex').slice(0, 64);
  const { task_id } = await call('/inferences', body, idem);
  for (;;) {
    await sleep(2500);
    const t = await call(`/inferences/tasks/${task_id}`);
    if (t.status === 'succeeded') return { images: t.result.base64_images.map((b) => Buffer.from(b, 'base64')), cost: t.result.balance_cost, left: t.result.remaining_balance };
    if (t.status === 'failed') throw new Error(`RD task failed: ${JSON.stringify(t.error)}`);
  }
}
