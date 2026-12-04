import { z } from 'zod';

/** ID в данных стабильны навсегда: на них ссылаются сейвы. */
export const idSchema = z.string().regex(/^[a-z][a-z0-9_]*$/, 'id: snake_case, начинается с буквы');

/** Ключ локализации, например "staff.bidder.name". */
export const i18nKeySchema = z.string().regex(/^[a-z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/);

/**
 * Все статы, на которые могут влиять эффекты. Новый стат: добавь сюда, подключи точку в core
 * (через `statMod` из core/effects.ts) и опиши в docs/DECISIONS.md. Опечатка в JSON — ошибка схемы.
 */
export const STATS = [
  /** Аукционный сбор зала (ставка-доля и фикс), множитель. */
  'auctionFee',
  /** Фрахт до страны (без перегона от зала), множитель. */
  'freight',
  /** Время, на которое каждая ставка продлевает таймер лота, множитель. */
  'timerSeconds',
  /** Шанс согласия продавца в переговорах, множитель (результат не выше 100%). */
  'negotiationChance',
  /** Цена продажи дилеру, множитель. */
  'salePrice',
  /** Время доставки судном, множитель (меньше — быстрее). */
  'shippingTime',
  /** Шанс повредить машину при перевозке, множитель. */
  'damageRisk',
  /** Шанс дилера найти скрытое состояние машины, множитель. */
  'dealerNitpick',
  /** Портовый сбор (в порту, где действует эффект), множитель. */
  'portFee',
  /** Перегон от зала до порта (в порту, где действует эффект), множитель. */
  'transfer',
  /** Рост доверия дилера за сделку (в стране филиала), множитель. */
  'trustGain',
  /** Задержка оплаты дилера (в стране филиала), множитель. */
  'payDelay',
  /** Шанс инспектора заметить подвох в лоте (мошенничество), множитель. */
  'fraudDetection',
  /** Шанс ареста машины на таможне при прибытии, множитель. */
  'customsRisk',
  /** Цена ремонта и подготовки машины, множитель. */
  'repairCost',
  /** Время ремонта и подготовки машины, множитель (меньше — быстрее). */
  'repairTime',
  /** Процент по кредитам за день, множитель (казначей). */
  'loanInterest',
  /** Хранение машины сверх бесплатных дней, множитель: на складе в Японии (в порту своего склада) и в стране прибытия. */
  'storage',
  /** Мест в контейнере, множитель от `container.slots` с округлением: +0.25 к четырём местам — пятая машина. */
  'containerSlots',
] as const;
export const statSchema = z.enum(STATS);
export type Stat = z.infer<typeof statSchema>;

/** Эффект: { stat: "auctionFee", mod: -0.1 }. Считается только в core/effects.ts. */
export const effectSchema = z.object({
  stat: statSchema,
  mod: z.number(),
  /** Эффект действует только в этом порту (свой склад); без поля — везде. */
  port: idSchema.optional(),
  /** Эффект действует только для дилеров этой страны (свой филиал); без поля — везде. */
  country: idSchema.optional(),
  /** Эффект действует только у этого дилера; без поля — у всех. */
  dealer: idSchema.optional(),
  /** Только для машины, подходящей под сегодняшнее объявление дилера (доска объявлений). */
  notice: z.literal(true).optional(),
  /** Только для этой модели / этого класса машин (тренды рынка); без поля — для всех. */
  model: idSchema.optional(),
  carClass: idSchema.optional(),
});

/** Условие разблокировки: { requires: { rank: 3, staff: ["lawyer"] } }. */
export const requiresSchema = z.object({
  rank: z.number().int().min(1).optional(),
  money: z.number().int().min(0).optional(),
  staff: z.array(idSchema).optional(),
  officeLevel: z.number().int().min(1).optional(),
  /** Сколько сделок закрыто за всё время. */
  deals: z.number().int().min(0).optional(),
  /** Сколько стран уже открыто (их собственные условия выполнены). */
  countries: z.number().int().min(1).optional(),
  /** Репутация компании (крупные контракты, v48). */
  reputation: z.number().int().min(0).optional(),
});

export type Effect = z.infer<typeof effectSchema>;
export type Requires = z.infer<typeof requiresSchema>;

/** Собственность с ежедневным содержанием (склады, свои суда, филиалы): что куплено и по какой день оплачено. */
export const ownedStateSchema = z.object({ owned: z.array(z.string()), paidThroughDay: z.number().int() });
export type OwnedState = z.infer<typeof ownedStateSchema>;
