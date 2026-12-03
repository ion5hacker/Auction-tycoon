import { z } from 'zod';
import { requiresSchema } from './common';

/** Части `balance.json` про рынок машин: генератор лотов, рыночная цена и заказы дилеров (собираются в balance.ts). */

const hexColor = z.string().regex(/^#[0-9a-f]{6}$/);
const weights = z.record(z.string(), z.number().positive());
export const range = z.object({ min: z.number(), max: z.number() }).refine((r) => r.min <= r.max, 'min must be <= max');

/** Генератор лотов. */
export const lotsBalanceSchema = z.object({
  /**
   * Цвета кузова: вес выпадения и три оттенка (блик, основной, тень) — ими перекрашиваются символы y/z/q спрайта машины.
   * Цвет лота не хранится в сейве: он выводится из id лота (core/lots/color.ts).
   */
  bodyColors: z
    .array(z.object({ id: z.string().regex(/^[a-z]+$/), weight: z.number().positive(), shades: z.tuple([hexColor, hexColor, hexColor]) }))
    .min(1),
  /** Оценки от лучшей к худшей. Явный порядок: у числовых ключей объекта он не гарантирован. */
  gradeOrder: z.array(z.string()).min(2),
  /** Вес выпадения оценки лота (S, 6, 5, 4.5, 4, 3.5, 3, 2, R). */
  gradeWeights: weights,
  /** Вес выпадения оценки салона (A–E). */
  interiorWeights: weights,
  /** Пробег за год эксплуатации, км. */
  mileagePerYear: range,
  /** Максимальный возраст машины на аукционе, лет. */
  maxAgeYears: z.number().int().positive(),
  /** Дефекты на схеме кузова: код = тип + степень (A2, U1, W3, C1), X — замена детали. */
  defects: z.object({
    zones: z.array(z.string()).min(1),
    typeWeights: weights,
    severityWeights: weights,
    /** Сколько дефектов у лота данной оценки. */
    countByGrade: z.record(z.string(), range),
  }),
  /** Скрытое состояние: оценка иногда не отражает правду. */
  hidden: z.object({
    /** Шанс, что реальная оценка отличается от заявленной на шаг. */
    mismatchChance: z.number().min(0).max(1),
    /** При расхождении: доля случаев, когда машина хуже оценки. */
    worseShare: z.number().min(0).max(1),
    /** Сколько дефектов скрыто от схемы, если машина хуже оценки. */
    hiddenDefects: range,
  }),
  /** Шанс скрытого резерва у лота. */
  reserveChance: z.number().min(0).max(1),
  /** Резерв как доля рыночной цены. */
  reserveShare: range,
  /** Стартовая цена как доля рыночной. */
  startPriceShare: range,
});

/** Модель рыночной цены. */
export const marketBalanceSchema = z.object({
  /** Насыщение: цена × (1 − step × запас модели в стране), не ниже floor; запас тает на decayPerDay в день (экспоненциально). */
  saturation: z.object({ step: z.number().min(0), floor: z.number().min(0).max(1), decayPerDay: z.number().min(0).max(1) }),
  /** Год игрового мира: от него считается возраст машин. */
  referenceYear: z.number().int(),
  /** Множитель цены по оценке салона. */
  interiorMultiplier: z.record(z.string(), z.number().positive()),
  /** Потеря цены за год возраста, доля. */
  depreciationPerYear: z.number().min(0).max(0.5),
  /** Минимальная доля цены после амортизации. */
  depreciationFloor: z.number().min(0).max(1),
  /** Цена JDM-легенд: множитель возраста = 1 + рост за год × возраст, не выше потолка. */
  legend: z.object({ growthPerYear: z.number().min(0).max(0.2), cap: z.number().min(1) }),
  /** Скидка за каждые 10 000 км сверх нормы, доля. */
  mileagePer10k: z.number().min(0).max(0.2),
  /** Множитель цены по оценке лота. */
  gradeMultiplier: z.record(z.string(), z.number().positive()),
  /** Разброс цены продажи вокруг рыночной, доля (± значение). */
  priceNoise: z.number().min(0).max(0.5),
});

/** Заказы дилеров по описанию. */
export const ordersBalanceSchema = z.object({
  /** Дилеры с доверием ниже этого заказов не дают. */
  minTrust: z.number().int().min(0),
  maxOpenPerDealer: z.number().int().positive(),
  maxOpen: z.number().int().positive(),
  /** Шанс нового заказа от подходящего дилера в игровой день. */
  chancePerDay: z.number().min(0).max(1),
  deadlineDays: z.object({ min: z.number().int().positive(), max: z.number().int().positive() }),
  /** Какие минимальные оценки дилер может потребовать. */
  grades: z.array(z.string()).min(1),
  /** Цена заказа = средняя базовая цена класса × множитель оценки × это число. */
  priceFactor: z.number().positive(),
  trustGain: z.number().int().min(0),
  trustLossExpired: z.number().int().min(0),
  trustLossWrong: z.number().int().min(0),
  /** Заказ по номеру лота: дилер называет зал, лот и бюджет; прибыль игрока — комиссия. */
  lot: z.object({
    requires: requiresSchema,
    /** Шанс заказа по лоту в день у дилера, у которого нет другого заказа. */
    chancePerDay: z.number().min(0).max(1),
    /** Бюджет = рыночная цена лота × это число; сверх бюджета дилер не возмещает. */
    budgetFactor: z.number().min(1),
    /** Комиссия сверх возмещённых затрат, доля. */
    commission: z.number().min(0).max(1),
    /** Сколько дней после дня торгов есть на доставку. */
    deliveryDays: z.number().int().min(1),
    /** Аванс дилера при принятии заказа: доля выплаты по порогам доверия (по возрастанию). */
    prepay: z.array(z.object({ minTrust: z.number().int().min(0), share: z.number().min(0).max(1) })),
  }),
});
