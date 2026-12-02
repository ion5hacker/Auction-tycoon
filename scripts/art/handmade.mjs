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

/**
 * Неоновая вывеска офиса 22×9: рамка и силуэт машины (крыша со стёклами, кузов, колёса) с полосами скорости. Горит — неон темы (n), погасшая трубка — сланец (s),
 * корпус вывески — тушь (k). Кадр `half` — барахлит половина трубки (машина гаснет, рамка горит). Порядок мигания — в anims.json.
 */
const NEON_ON = [
  'kkkkkkkkkkkkkkkkkkkkkk',
  'knnnnnnnnnnnnnnnnnnnnk',
  'knnn......nnnnn.....nk',
  'kn......nn..n..nn...nk',
  'kn.nn.nnnnnnnnnnnnn.nk',
  'kn....nnnnnnnnnnnnnnnk',
  'kn......nn.....nn...nk',
  'knnnnnnnnnnnnnnnnnnnnk',
  'kkkkkkkkkkkkkkkkkkkkkk',
];
const NEON_HALF = NEON_ON.map((r, y) => (y === 0 || y === 1 || y >= 7 ? r : r.slice(0, 2) + r.slice(2, 20).replaceAll('n', 's') + r.slice(20)));
const NEON_OFF = NEON_ON.map((r) => r.replaceAll('n', 's'));

/** Волны под судном 11×3, 4 кадра: гребни (x) катятся вправо по пикселю, под ними — рябь (m). */
const WAVE_ROW = ['..x....x...', '.x.x..x.x..', 'm...mm...mm'];
const roll = (row, n) => row.slice(-n) + row.slice(0, row.length - n);
const waves = (n) => WAVE_ROW.map((r) => (n ? roll(r, n) : r));

/**
 * Монетка 10×10 при вращении: эллипс сужается от анфаса до ребра. Ободок — оранжевый (9), тело — янтарь (A),
 * светлая половина — жёлтый (B), блик — белый (J), на анфасе — гравировка (9).
 */
function coin(width) {
  const S = 10;
  const c = 4.5;
  const g = Array.from({ length: S }, () => Array(S).fill('.'));
  const half = width / 2;
  for (let y = 0; y < S; y++) {
    const dy = (y - c) / 5;
    const hw = half * Math.sqrt(Math.max(0, 1 - dy * dy));
    const x0 = Math.round(c - hw + 0.01);
    const x1 = Math.round(c + hw - 0.01);
    for (let x = x0; x <= x1; x++) {
      const edge = x === x0 || x === x1 || y === 0 || y === S - 1 || (Math.abs(dy) > 0.75 && (x === x0 + 1 || x === x1 - 1));
      g[y][x] = edge ? '9' : x <= c - (width > 4 ? 1 : 0) ? 'B' : 'A';
    }
  }
  if (width >= 8) {
    // Гравировка — знак иены.
    for (const [x, y] of [[3, 3], [6, 3], [4, 4], [5, 4], [3, 5], [4, 5], [5, 5], [6, 5], [4, 6], [5, 6]]) if (Math.abs(x - c) <= half - 1.5) g[y][x] = '9';
    g[2][2] = 'J';
  } else if (width >= 4) g[2][Math.round(c - half + 1)] = 'J';
  return g.map((r) => r.join(''));
}

/** Искра 7×7 у штампа «Продано», 4 кадра: точка → крест → звезда → гаснущий крест. */
const SPARKS = [
  ['.......', '.......', '.......', '...J...', '.......', '.......', '.......'],
  ['.......', '.......', '...B...', '..BJB..', '...B...', '.......', '.......'],
  ['...B...', '.B.B.B.', '..BJB..', 'BBJJJBB', '..BJB..', '.B.B.B.', '...B...'],
  ['.......', '...A...', '.......', '.A.B.A.', '.......', '...A...', '.......'],
];

/**
 * Пол лобби (офис `building`) 160×56 под сгенерированной стеной 160×40: тёмная полированная плитка 16×8 со смещением рядов
 * (O — плитка, N — швы), под светлыми пикселями нижнего ряда стены (окна, огни) — отражения (M, затем L), тающие книзу шахматкой.
 */
export function lobbyFloor(wallRows) {
  const W = wallRows[0].length;
  const H = 56;
  const BRIGHT = new Set(['A', 'B', '9', 'H', 'I', 'G', '2', '3', 'J', 'K']);
  // Светлые колонки — по нескольким нижним рядам стены (там подоконники и огни города).
  const lit = Array.from({ length: W }, (_, x) => wallRows.slice(-12, -2).filter((r) => BRIGHT.has(r[x])).length >= 3);
  const rows = [];
  for (let y = 0; y < H; y++) {
    let row = '';
    for (let x = 0; x < W; x++) {
      const shift = Math.floor(y / 8) % 2 ? 8 : 0;
      let ch = y % 8 === 0 || (x + shift) % 16 === 0 ? 'N' : 'O';
      if (lit[x] && y < 24 && (x + y) % 2 === 0) ch = y < 3 ? 'L' : y < 12 ? 'M' : (x + y) % 4 === 0 ? 'M' : ch;
      row += ch;
    }
    rows.push(row);
  }
  return rows;
}

export const HANDMADE = {
  neon_sign_on: NEON_ON,
  neon_sign_half: NEON_HALF,
  neon_sign_off: NEON_OFF,
  ...Object.fromEntries([0, 1, 2, 3].map((n) => [`waves_${n}`, waves(n)])),
  ...Object.fromEntries([10, 8, 5, 2].map((w, n) => [`coin_${n}`, coin(w)])),
  ...Object.fromEntries(SPARKS.map((rows, n) => [`spark_${n}`, rows])),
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
  // Штат, который работает сам: логист — в сигнальном жилете, агент — в фиолетовом костюме, закупщик — в зелёном пиджаке,
  // казначей — тёмный костюм с золотым галстуком, маркетолог — розовый свитер.
  worker_logistician: worker({ hair: '6', coat: '9', collar: 'A', tie: 'N' }),
  worker_sales_agent: worker({ coat: 'R', collar: 'J', tie: 'T' }),
  worker_buyer: worker({ hair: '5', coat: 'E', collar: 'J', tie: '8' }),
  worker_treasurer: worker({ hair: 'L', coat: 'O', collar: 'J', tie: 'B' }),
  worker_marketer: worker({ hair: '6', coat: 'S', collar: 'T' }),
};
