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

export const HANDMADE = {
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
