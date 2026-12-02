// Спрайты, нарисованные вручную на палитре арта (символы — из ART в lib.mjs): слишком мелкие для генератора.
// build.mjs кладёт их в sprites.json вместе с выбранными сгенерированными.

/** Сотрудник за столом, 8×10: волосы, лицо, одежда роли (нижние 2 ряда закрывает стол). */
function worker({ hair = 'P', coat, collar = coat, tie = collar }) {
  return [
    `..${hair}${hair}${hair}${hair}..`,
    `.${hair}${hair}${hair}${hair}${hair}${hair}.`,
    `.${hair}UUUU${hair}.`,
    '.UPUUPU.',
    '..UVVU..',
    '...VV...',
    `.${coat}${coat}${collar}${tie}${coat}${coat}.`,
    `${coat}${coat}${coat}${tie}${tie}${coat}${coat}${coat}`,
    `${coat}${coat}${coat}${coat}${coat}${coat}${coat}${coat}`,
    `${coat}${coat}${coat}${coat}${coat}${coat}${coat}${coat}`,
  ];
}

/** Рабочий стол 24×10: столешница с бликом, тёмная передняя панель с ящиком, ножки. */
const DESK = [
  '233333333333333333333332',
  '444444444444444444444444',
  '555555555555555555555555',
  '.6444444444444444444446.',
  '.6444444444444466666646.',
  '.6444444444444465VV5646.',
  '.6444444444444466666646.',
  '.6666666666666666666666.',
  '.66..................66.',
  '.66..................66.',
];

/** Телефон с международной линией, 12×14: красный аппарат с трубкой на подставке (генератор рисовал столик). */
const PHONE = [
  '............',
  '..PPPPPPPP..',
  '.P88888888P.',
  '.P8PP88PP8P.',
  '..P888888P..',
  '.PPPPPPPPPP.',
  '.P77777777P.',
  '.P7J7J7J77P.',
  '.P77777777P.',
  '.PPPPPPPPPP.',
  '344444444443',
  '.5........5.',
  '.5........5.',
  '.5........5.',
];

/** Тележка с инструментами, 12×12: красная, с ящиками и гаечным ключом наверху. */
const TOOL_CART = [
  '......LL....',
  '.....L..L...',
  '......LL....',
  '.PPPPPPPPPP.',
  '.P88888888P.',
  '.P8LLLLLL8P.',
  '.P88888888P.',
  '.P8LLLLLL8P.',
  '.P88888888P.',
  '.PPPPPPPPPP.',
  '..PP....PP..',
  '..MM....MM..',
];

/**
 * Символы кузова машины: цвет подставляется кодом (`bodyColors` в balance.json), здесь — серый по умолчанию.
 * y — блик сверху, z — основной цвет, q — тень снизу.
 */
export const HANDMADE_PALETTE = { y: '#c0cbdc', z: '#8b9bb4', q: '#5a6988' };

/**
 * Машина сбоку, 32×12, мордой влево — заглушка по классу, пока нет арта генератора. Кузов — прямоугольник
 * `body` (от x0 до x1, от ряда `top` до 8), кабина — трапеция над ним (`cab`: x0, x1, верхний ряд, скосы спереди и сзади),
 * колёса — 3 ряда внизу с центрами `wheels`. Фара (B) спереди, фонарь (8) сзади, тёмные стёкла F (не сливаются ни с одним цветом кузова), стойка посередине.
 */
function carSide({ body: [bx0, bx1, top], cab: [cx0, cx1, ctop, slantF, slantR], wheels, bed = null }) {
  const W = 32;
  const grid = Array.from({ length: 12 }, () => Array(W).fill('.'));
  const put = (x, y, ch) => { if (x >= 0 && x < W && y >= 0 && y < 12) grid[y][x] = ch; };
  const rows = top - ctop;
  for (let r = ctop; r < top; r++) {
    const frac = rows <= 1 ? 0 : (top - 1 - r) / (rows - 1);
    const l = cx0 + Math.round(slantF * frac);
    const rr = cx1 - Math.round(slantR * frac);
    const mid = Math.round((l + rr) / 2);
    for (let x = l; x <= rr; x++) put(x, r, r === ctop ? 'y' : x === l || x === rr || x === mid ? 'z' : 'F');
  }
  for (let r = top; r <= 8; r++) for (let x = bx0; x <= bx1; x++) put(x, r, r === top ? 'y' : r === 8 ? 'q' : 'z');
  if (bed) for (let x = bed[0]; x <= bed[1]; x++) put(x, top - 1, 'q');
  put(bx0, top + 1, 'B');
  put(bx1, top + 1, '8');
  for (const wx of wheels) {
    for (let x = wx - 1; x <= wx + 1; x++) put(x, 8, 'P');
    for (let x = wx - 2; x <= wx + 2; x++) put(x, 10, x === wx ? 'L' : 'P');
    for (let x = wx - 1; x <= wx + 1; x++) (put(x, 9, 'P'), put(x, 11, 'P'));
    put(wx, 10, 'L');
  }
  return grid.map((r) => r.join(''));
}

/**
 * Накладки дефектов 5×5 по типу (A царапина, U вмятина, W волна/перекрас, C коррозия, X замена детали) — под машину 64×32.
 * В каждой есть и светлый, и тёмный пиксель — видна на кузове любого цвета.
 */
const DEFECTS = {
  defect_A: ['.....', 'J....', '.JJ..', '...JJ', 'PPPPP'],
  defect_U: ['.PPP.', 'PKKKP', 'PKPKP', 'PKKKP', '.PPP.'],
  defect_W: ['A...A', '.A.A.', '..P..', '.A.A.', 'A...A'],
  defect_C: ['9.5.9', '.5P5.', '5PPP5', '.5P5.', '9.5.9'],
  defect_X: ['8...8', '.8.8.', '..P..', '.8.8.', '8...8'],
};

/** Неоновая вывеска офиса 18×7 (машина в рамке): горит — неон темы, погасла — сланец. Кадры мигания — в anims.json. */
const NEON_ON = [
  'kkkkkkkkkkkkkkkkkk',
  'knnnnnnnnnnnnnnnnk',
  'kn......nnnn....nk',
  'kn...nnnnnnnnn..nk',
  'kn....n.....n...nk',
  'knnnnnnnnnnnnnnnnk',
  'kkkkkkkkkkkkkkkkkk',
];
const NEON_OFF = NEON_ON.map((r) => r.replaceAll('n', 's'));

/** Волны под судном на карте, 9×2, два кадра со сдвигом. */
const WAVES_0 = ['..x...x..', '.x.x.x.x.'];
const WAVES_1 = ['x...x...x', '.x.x.x.x.'];

/** Монетка 6×6, кадры вращения: анфас, вполоборота, ребро. */
const COIN_0 = ['.AAAA.', 'ABBBBA', 'ABAABA', 'ABAABA', 'ABBBBA', '.AAAA.'];
const COIN_1 = ['..AA..', '.ABBA.', '.ABAA.', '.ABAA.', '.ABBA.', '..AA..'];
const COIN_2 = ['..AA..', '..9A..', '..9A..', '..9A..', '..9A..', '..AA..'];

export const HANDMADE = {
  neon_sign_on: NEON_ON,
  neon_sign_off: NEON_OFF,
  waves_0: WAVES_0,
  waves_1: WAVES_1,
  coin_0: COIN_0,
  coin_1: COIN_1,
  coin_2: COIN_2,
  car_sedan: carSide({ body: [1, 30, 6], cab: [8, 23, 3, 3, 3], wheels: [6, 25] }),
  car_hatch: carSide({ body: [2, 28, 6], cab: [8, 27, 3, 3, 0], wheels: [7, 24] }),
  car_suv: carSide({ body: [1, 30, 5], cab: [7, 29, 2, 2, 0], wheels: [6, 25] }),
  car_minivan: carSide({ body: [1, 30, 5], cab: [4, 29, 1, 3, 0], wheels: [6, 25] }),
  car_kei: carSide({ body: [6, 25, 6], cab: [9, 25, 2, 1, 0], wheels: [9, 22] }),
  car_sport: carSide({ body: [1, 30, 7], cab: [11, 24, 5, 3, 3], wheels: [6, 25] }),
  car_truck: carSide({ body: [1, 30, 6], cab: [3, 11, 2, 1, 0], wheels: [6, 25], bed: [13, 30] }),
  ...DEFECTS,

  desk: DESK,
  furniture_tool_cart: TOOL_CART,
  worker_mechanic: worker({ hair: '5', coat: 'G', collar: 'K' }),
  furniture_phone_line: PHONE,
  worker_bidder: worker({ coat: '9', collar: 'J', tie: '8' }),
  worker_senior_bidder: worker({ hair: 'L', coat: '0', collar: 'J', tie: 'B' }),
  worker_translator: worker({ hair: '5', coat: 'H', collar: 'J' }),
  worker_lawyer: worker({ coat: 'O', collar: 'J', tie: '7' }),
  worker_analyst: worker({ hair: '6', coat: 'D', collar: 'J' }),
  worker_inspector: worker({ hair: 'M', coat: 'K', collar: 'L' }),
};
