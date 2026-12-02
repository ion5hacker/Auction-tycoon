// Генерация вариантов арта через Retro Diffusion: `npm run art:gen -- [--max 2] [--only id1,id2] [--more] [--strength 0.3] [--dry]`.
// Варианты — в art/candidates/<id>/<n>.png; уже сгенерированное не перегенерируется (повтор не стоит денег),
// `--more` добавляет варианты к имеющимся (вместе с `--only`), `--strength` — сила img2img для эмоций.
// Эмоции (`from`) рисуются от выбранного базового портрета (art/picks.json), поэтому сначала выбери базы.
// Ключ: переменная RD_API_KEY (в облачной сессии его подставляет прокси).
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { balance, blank, decodePng, encodePng, flatten, generate, readPng, resizeNearest } from './lib.mjs';
import { allAssets } from './prompts.mjs';

const ROOT = new URL('../../art/', import.meta.url).pathname;
const arg = (name, d) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? d : process.argv[i + 1];
};
const maxUsd = Number(arg('max', 1));
const only = arg('only', '')?.split(',').filter(Boolean) ?? [];
const dry = process.argv.includes('--dry');
const more = process.argv.includes('--more') && only.length > 0;

const STYLE = 'rd_lite__default';
const PRICE = 0.05; // за картинку RD Lite
const BASE_VARIANTS = 4;
const FROM_VARIANTS = 2;
const STRENGTH = Number(arg('strength', 0.35)); // img2img: меняется выражение, человек остаётся

const picksPath = `${ROOT}picks.json`;
const picks = existsSync(picksPath) ? JSON.parse(readFileSync(picksPath, 'utf8')) : {};
const dir = (id) => `${ROOT}candidates/${id}`;
const have = (id) => existsSync(dir(id)) && readdirSync(dir(id)).some((f) => f.endsWith('.png'));

const todo = allAssets().filter((a) => (only.length === 0 || only.includes(a.id)) && (more || !have(a.id)));
const ready = todo.filter((a) => !a.from || picks[a.from] !== undefined);
for (const a of todo) if (!ready.includes(a)) console.log(`skip ${a.id}: сначала выбери базу ${a.from} в art/picks.json`);

const variants = (a) => a.variants ?? (a.from ? FROM_VARIANTS : BASE_VARIANTS);
const cost = (a) => variants(a) * PRICE;
const total = ready.reduce((s, a) => s + cost(a), 0);
console.log(`к генерации: ${ready.length} ассетов, ≈ $${total.toFixed(2)} (лимит $${maxUsd})`);
if (dry || ready.length === 0) process.exit(0);
if (total > maxUsd + 1e-9) {
  console.error('дороже лимита: подними --max или сузь --only');
  process.exit(1);
}
console.log('баланс до:', (await balance()).balance);

async function run(a) {
  // Фон рисуется целиком; предметы и портреты — с прозрачным фоном.
  // Прозрачный фон — предметам, портретам и машинам; фонам и баннерам — нет.
  const req = { prompt: a.prompt, prompt_style: a.style ?? STYLE, width: a.w, height: a.h, remove_bg: a.id.startsWith('car_') || a.w < 64, num_images: variants(a) };
  if (a.scene) {
    // Фон-основа — прямоугольники сцены этого уровня офиса (src/assets/scene.json) в цветах темы «Вечерняя Япония».
    const scene = JSON.parse(readFileSync(new URL('../../src/assets/scene.json', import.meta.url), 'utf8'));
    const pal = JSON.parse(readFileSync(new URL('../../src/assets/palette.json', import.meta.url), 'utf8')).evening;
    const png = blank(a.w, a.h);
    for (const r of scene.backgrounds[a.scene]) {
      const rgb = [1, 3, 5].map((i) => parseInt(pal[r.color].slice(i, i + 2), 16));
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) png.data.set([...rgb, 255], (y * a.w + x) * 4);
    }
    Object.assign(req, { input_image: encodePng(png).toString('base64'), strength: a.strength });
  }
  if (a.from) {
    const base = readPng(`${dir(a.from)}/${picks[a.from]}.png`);
    Object.assign(req, { input_image: encodePng(flatten(resizeNearest(base, a.w, a.h))).toString('base64'), strength: STRENGTH });
  }
  const r = await generate(req);
  mkdirSync(dir(a.id), { recursive: true });
  const start = readdirSync(dir(a.id)).filter((f) => f.endsWith('.png')).length;
  r.images.forEach((buf, i) => {
    const png = decodePng(buf);
    writeFileSync(`${dir(a.id)}/${start + i + 1}.png`, encodePng(png.width === a.w && png.height === a.h ? png : resizeNearest(png, a.w, a.h)));
  });
  console.log(`${a.id}: ${r.images.length} шт., $${r.cost}, осталось $${r.left}`);
}

// Два запроса одновременно — столько параллельных задач даёт API.
const queue = [...ready];
await Promise.all([0, 1].map(async () => {
  for (let a = queue.shift(); a; a = queue.shift()) await run(a).catch((e) => console.error(`${a.id}: ${e.message}`));
}));
