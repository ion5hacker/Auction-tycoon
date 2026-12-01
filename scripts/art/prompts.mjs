// Что генерировать: портреты персонажей и дилеров. Описание персонажа повторяется в каждой эмоции — так генератор
// держит одного и того же человека; эмоции рисуются img2img от выбранного базового портрета (см. generate.mjs).
import { readFileSync } from 'node:fs';

/** Внешность персонажей (id из characters.json; дилеры — из dealers.json, портрет `portrait_<id>`). */
export const LOOKS = {
  gen: '78-year-old Japanese man, former car mechanic, short white crew-cut hair, thick white eyebrows, small white mustache, toothpick in mouth, faded navy work jacket over white undershirt',
  misaki: '31-year-old Japanese woman, port dispatcher, short practical black bob haircut, orange high-visibility vest over navy uniform, headset with microphone',
  oda: 'Japanese man in his 50s, car auction inspector, gray work cap, thin rectangular glasses, white inspection coat, pen behind ear',
  kawashima: 'slim Japanese bank manager in his 40s, perfect dark suit and tie, slicked-back black hair',
  kumagai: '75-year-old big Japanese man with a bushy gray beard, thick wool hat with earflaps, padded red winter jacket',
  tanaka: 'Japanese auction trader in his 30s, slick black hair, bright red tie, white shirt, sharp jawline',
  nishida: 'bored middle-aged Japanese customs officer, navy peaked cap with badge, uniform jacket, heavy-lidded eyes',
  dealer_vadim: 'middle-aged Russian car dealer, short brown stubble, buzz cut, fur-trimmed brown leather jacket, suspicious squint',
  dealer_bat: 'broad-faced Mongolian trader, warm friendly smile, fur hat, deel-collar jacket in blue',
  dealer_asan: 'Kyrgyz car dealer in his 40s, white kalpak felt hat, black mustache, clever half-smile',
  dealer_jack: 'tanned New Zealand businessman, sandy short hair, light gray suit with open collar, strict look',
  dealer_mike: 'Los Angeles classic car collector, aviator sunglasses on head, tan skin, open Hawaiian shirt, big grin',
  dealer_oliver: 'British car collector from Liverpool, tweed flat cap, neat ginger beard, tweed jacket and tie',
};

/** Выражение лица по эмоции. */
export const EMOTIONS = {
  neutral: 'calm neutral expression',
  happy: 'wide happy smile, cheerful',
  stern: 'serious strict look, slight frown, natural skin tone',
  sad: 'quietly sad, eyes looking down, small nostalgic smile, same clothes',
  surprised: 'surprised, eyebrows raised, mouth open',
};

const STYLE = 'bust portrait, head and shoulders, front-facing, expressive face, evening light';

const characters = JSON.parse(readFileSync(new URL('../../src/data/characters.json', import.meta.url)));

/**
 * Список портретов. Базовый — первая эмоция персонажа (у дилеров одна): генерируется с нуля, несколько вариантов.
 * Остальные — `from` базового: img2img с той же внешностью и новым выражением.
 */
export function portraitAssets() {
  const out = [];
  for (const c of characters) {
    const look = LOOKS[c.id];
    if (!look) throw new Error(`no look for ${c.id}`);
    const id = (e) => c.sprites?.[e] ?? `portrait_${c.id}_${e}`;
    const [first, ...rest] = c.emotions;
    out.push({ id: id(first), w: 32, h: 32, prompt: `${STYLE}, ${look}, ${EMOTIONS[first]}` });
    for (const e of rest) out.push({ id: id(e), w: 32, h: 32, from: id(first), prompt: `${STYLE}, ${look}, ${EMOTIONS[e]}` });
  }
  return out;
}

/** Мебель офиса (furniture.json): стоит у стены, 16×16, вид сбоку. */
const FURNITURE = {
  phone_line: 'black office desk telephone with coiled cable on a small side table',
  coffee_machine: 'small espresso coffee machine with a steaming cup on a cabinet',
  second_monitor: 'computer monitor with glowing blue screen on a small desk',
  archive_cabinet: 'gray metal archive filing cabinet with three drawers',
};
export const objectAssets = () =>
  Object.entries(FURNITURE).map(([id, what]) => ({ id: `furniture_${id}`, w: 16, h: 16, variants: 2, prompt: `single object, side view, ${what}` }));

/** Фон офиса по уровню (offices.json), 160×96: стена сверху (до y≈40), пол снизу — на пол встают столы и сотрудники. */
const BACKDROPS = {
  desk: 'tiny rented room, bare dark blue wall, one small window with city lights at night on the right, dark wooden floor',
};
export const backdropAssets = () =>
  Object.entries(BACKDROPS).map(([id, what]) => ({
    id: `office_${id}`,
    w: 160,
    h: 96,
    variants: 1,
    prompt: `side view interior of an empty Japanese office at evening, wall in the upper half, empty floor in the lower half, no furniture, no people, ${what}`,
  }));

/** Всё, что умеет делать конвейер. */
export const allAssets = () => [...portraitAssets(), ...objectAssets(), ...backdropAssets()];
