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
  dealer_irina: 'Russian businesswoman in her 40s, short blond hair, warm gray coat, sharp practical look',
  dealer_gosha: 'young Russian car reseller, tracksuit jacket, baseball cap, cheeky grin',
  dealer_oyuna: 'Mongolian woman dealer, long black braid, padded blue deel jacket, confident smile',
  dealer_aigul: 'Kyrgyz businesswoman, headscarf with pattern, smart jacket, calm attentive eyes',
  dealer_aroha: 'Maori woman car importer, wavy dark hair, green jacket, traditional pendant necklace, kind but strict',
  dealer_carlos: 'Cuban-American car collector, slicked black hair, white linen shirt, gold chain, big smile',
  dealer_hannah: 'British woman car dealer, red short hair, round glasses, tweed blazer, polite reserved smile',
  dealer_rashid: 'Emirati businessman, white kandura and ghutra headdress, neat black beard, calm confident look',
  dealer_farah: 'Arab woman trader in her 30s, elegant black hijab, gold earrings, businesslike smile',
  dealer_wanjiru: 'Kenyan woman car importer, short natural hair, bright patterned dress, cheerful laugh',
  dealer_otieno: 'Kenyan businessman in his 50s, gray short beard, safari shirt, wise patient look',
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

/**
 * Фон офиса по уровню (offices.json), 160×96: стена сверху (до y≈40), пол снизу — на пол встают столы и сотрудники.
 * Стиль `platformer` — строгий вид сбоку (default рисовал комнату в перспективе, столы сцены в неё не вставали).
 */
const BACKDROPS = {
  desk: 'tiny rented room, bare dark blue wall, one small window with city lights at night on the right, dark wooden floor',
  room: 'small office room, two windows with night rooftops, a shelf line on the wall, gray carpet floor',
  floor: 'open-plan office floor, large window wall with night skyline, glass partition on the left, polished floor',
  building: 'company lobby wall, glowing sign without readable text, tall windows with night city, marble floor',
};
/**
 * Большим офисам (2–4 ряда столов) нужен пол с y=40, как у сцены из прямоугольников: с нуля генератор рисует перспективу,
 * поэтому они идут img2img от этой сцены (`scene`), а модель добавляет детали.
 */
const FROM_SCENE = new Set(['floor', 'building']);
export const backdropAssets = () =>
  Object.entries(BACKDROPS).map(([id, what]) => ({
    id: `office_${id}`,
    w: 160,
    h: 96,
    variants: id === 'desk' ? 2 : 3,
    style: 'rd_lite__platformer',
    ...(FROM_SCENE.has(id) ? { scene: id, strength: 0.55 } : {}),
    prompt: `side view interior of an empty Japanese office at evening, flat wall in the upper half, empty floor in the lower half, no furniture, no people, ${what}`,
  }));

/**
 * Машины сбоку по классам (cars.json), 64×32, мордой влево. Кузов светло-серый: при сборке его оттенки становятся
 * символами y/z/q и перекрашиваются кодом в цвет лота (balance.lots.bodyColors).
 */
const CARS = {
  kei: 'tiny boxy japanese kei car',
  hatch: 'compact five-door hatchback',
  sedan: 'four-door sedan with a long trunk',
  minivan: 'tall minivan with a sliding side door',
  suv: 'boxy SUV with roof rails',
  sport: 'low sports coupe',
  truck: 'small japanese kei pickup truck with an open cargo bed',
};
export const carAssets = () =>
  Object.entries(CARS).map(([id, what]) => ({
    id: `car_${id}`,
    w: 64,
    h: 32,
    variants: 4,
    prompt: `single car, strict side view, facing left, ${what}, plain light gray paint, dark tinted windows, black tires, no background`,
  }));

/** Баннеры аукционных залов (auctions.json), 160×64 — шапка зала на вкладке «Аукцион». */
const HALLS = {
  tokyo_central: 'huge modern hall, bright white and cyan lights',
  hokkaido_regional: 'rustic hall, snowy yard, wooden beams, 4WD cars and kei trucks',
  classic_yokohama: 'old brick warehouse with classic 80s sports cars',
  tender_osaka: 'quiet office room with sealed envelopes and a wooden bid box',
  nagoya_network: 'big dealer network yard with sedans parked in rows',
  sendai_tohoku: 'regional hall, autumn trees outside the windows',
  niigata_coast: 'seaside car yard, port cranes and sea behind',
  osaka_tradein: 'busy trade-in car lot at night, neon signs without readable text',
  shizuoka_fleet: 'long lines of identical white fleet vans',
  tokyo_premium: 'luxury car showroom, polished floor, spotlights',
};
export const hallAssets = () =>
  Object.entries(HALLS).map(([id, what]) => ({
    id: `hall_${id}`,
    w: 160,
    h: 64,
    variants: 2,
    prompt: `wide banner, japanese used car auction, ${what}, evening, no text, no letters`,
  }));

/**
 * Стена лобби для офиса `building` (16 мест, 4 ряда столов — пол нужен с y=40): целиком 160×96 генератор кладёт пол на y≈70,
 * поэтому генерируется только стена полосой 160×40, а пол — плитка из handmade.mjs; build.mjs склеивает их в `office_building`.
 */
export const wallAssets = () => [
  {
    id: 'office_building_wall',
    w: 160,
    h: 40,
    variants: 3,
    prompt: 'wide strip of a corporate lobby wall at night, flat front view, tall windows with night city skyline, dark wood wall panels between windows, no text, no letters, no people, no floor',
  },
];

/** Портреты нанимаемых ролей (staff.json) для катсцены найма, 32×32: в стиле портретов персонажей, одежда — как у фигурки за столом. */
const ROLE_LOOKS = {
  bidder: 'young Japanese auction bidder, neat short black hair, white shirt with red tie, holding a bidding paddle, focused look',
  translator: 'Japanese translator woman in her 30s, brown bob haircut, glasses, sky blue cardigan, friendly smile',
  lawyer: 'Japanese lawyer in his 50s, gray hair combed back, dark navy suit, red tie, serious look',
  analyst: 'young Japanese analyst, messy dark hair, green sweater over white shirt, thinking expression',
  inspector: 'Japanese car inspector woman, gray work cap, light gray work jacket, clipboard, attentive look',
  mechanic: 'Japanese car mechanic, brown hair, dark blue overalls, smudge of oil on cheek, cheerful grin',
  logistician: 'Japanese logistics worker, orange high-visibility vest over dark shirt, hard hat, energetic look',
  sales_agent: 'Japanese sales agent woman, long black hair in ponytail, purple business suit, confident smile',
  buyer: 'Japanese car buyer in his 40s, short brown hair, green blazer, white shirt, red tie, sharp eyes',
  treasurer: 'older Japanese accountant, silver hair, round glasses, black suit with gold tie, calm expression',
  marketer: 'young Japanese marketer, stylish dark hair, pink sweater, wide smile',
};
export const roleAssets = () =>
  Object.entries(ROLE_LOOKS).map(([id, look]) => ({
    id: `portrait_role_${id}`,
    w: 32,
    h: 32,
    variants: 3,
    prompt: `bust portrait, head and shoulders, front-facing, expressive face, evening light, ${look}`,
  }));

/** Всё, что умеет делать конвейер. */
export const allAssets = () => [...portraitAssets(), ...objectAssets(), ...backdropAssets(), ...carAssets(), ...hallAssets(), ...wallAssets(), ...roleAssets()];
