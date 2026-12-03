import { z } from 'zod';

const offerSchema = z.object({
  carId: z.string(),
  dealerId: z.string(),
  /** Валюта торга (валюта страны); цены offer/ceiling — в её единицах. */
  currency: z.string(),
  offer: z.number().int().min(0),
  ceiling: z.number().int().min(0),
  found: z.boolean(),
  roundsLeft: z.number().int().min(0),
  expiresAtMs: z.number(),
  rng: z.number().int().min(0),
});

const dealSchema = z.object({
  carId: z.string(),
  modelId: z.string(),
  dealerId: z.string(),
  countryId: z.string(),
  soldAtMs: z.number(),
  /** Выручка в иенах по курсу на момент продажи. */
  salePrice: z.number().int().min(0),
  /** Сколько заплатил дилер в своей валюте, курс на момент продажи и вклад курса в йенах (против базового курса). */
  currency: z.string(),
  local: z.number().int().min(0),
  rate: z.number().positive(),
  fxEffect: z.number().int(),
  cost: z.number().int().min(0),
  freight: z.number().int().min(0),
  /** Хранение, удержанное из выручки (v44; у старых сделок нет). */
  storage: z.number().int().min(0).optional(),
  profit: z.number().int(),
});

/** Долг дилера; `storage` — хранение, которое удержится из оплаты в день оплаты (v44). */
export const receivableSchema = z.object({ carId: z.string(), dealerId: z.string(), amount: z.number().int().min(0), dueAtMs: z.number(), storage: z.number().int().min(0).optional() });

export const ledgerEntrySchema = z.object({
  atMs: z.number(),
  kind: z.enum(['purchase', 'freight', 'sale', 'salary', 'office', 'interest', 'loan', 'storage']),
  amount: z.number().int(),
  carId: z.string(),
});

export const salesStateSchema = z.object({
  offers: z.record(z.string(), offerSchema),
  journal: z.array(dealSchema),
  stats: z.object({ deals: z.number().int().min(0), profit: z.number().int() }),
});

export const orderSchema = z.object({
  id: z.string(),
  dealerId: z.string(),
  carClass: z.string(),
  /** Минимальная оценка (по заявленной в листе). */
  minGrade: z.string(),
  /** Фиксированная цена в иенах: без торга и без курса. У заказа по лоту цены нет (0): платят бюджет и комиссия. */
  price: z.number().int().min(0),
  createdAtMs: z.number(),
  deadlineMs: z.number(),
  /** 'desc' — по описанию, 'lot' — по номеру лота. */
  kind: z.enum(['desc', 'lot']),
  /** Конкретный лот (для kind 'lot'). */
  lot: z.object({ id: z.string(), hallId: z.string(), number: z.number().int(), modelId: z.string() }).nullable(),
  /** Максимум затрат, который дилер возместит, иены (0 — для заказа по описанию). */
  budget: z.number().int().min(0),
  commission: z.number().min(0),
  /** Принят игроком; заказы по описанию действуют сразу. */
  accepted: z.boolean(),
  /** Полученный аванс, иены. */
  advance: z.number().int().min(0),
  /** До какого момента заказ можно принять (для 'desc' — срок). */
  buyByMs: z.number(),
});
export const ordersStateSchema = z.object({
  open: z.array(orderSchema),
  nextId: z.number().int().min(1),
  generatedThroughDay: z.number().int(),
});
