import { z } from 'zod';

const weights = z.record(z.string(), z.number().positive());
const range = z.object({ min: z.number(), max: z.number() }).refine((r) => r.min <= r.max, 'min must be <= max');

export const balanceSchema = z.object({
  startMoney: z.number().int().min(0),
  /** Лимит офлайн-прогресса, часы. */
  maxOfflineHours: z.number().positive(),
  /** Опыт, нужный для перехода на уровень N (индекс 0 = уровень 2). */
  xpCurve: z.array(z.number().int().positive()).min(1),
  /** Автосейв не чаще, чем раз в N мс. */
  autosaveThrottleMs: z.number().int().positive(),
  /** Генератор лотов. */
  lots: z.object({
    /** Вес выпадения оценки лота (S, 6, 5, 4.5, 4, 3.5, 3, 2, R). */
    gradeWeights: weights,
    /** Вес выпадения оценки салона (A–E). */
    interiorWeights: weights,
    /** Пробег за год эксплуатации, км. */
    mileagePerYear: range,
    /** Шанс скрытого резерва у лота. */
    reserveChance: z.number().min(0).max(1),
    /** Резерв как доля рыночной цены. */
    reserveShare: range,
    /** Стартовая цена как доля рыночной. */
    startPriceShare: range,
  }),
  /** Модель рыночной цены. */
  market: z.object({
    /** Потеря цены за год возраста, доля. */
    depreciationPerYear: z.number().min(0).max(0.5),
    /** Минимальная доля цены после амортизации. */
    depreciationFloor: z.number().min(0).max(1),
    /** Скидка за каждые 10 000 км сверх нормы, доля. */
    mileagePer10k: z.number().min(0).max(0.2),
    /** Множитель цены по оценке лота. */
    gradeMultiplier: z.record(z.string(), z.number().positive()),
    /** Разброс цены продажи вокруг рыночной, доля (± значение). */
    priceNoise: z.number().min(0).max(0.5),
  }),
  /** Комиссия посредника на ранге 1 (доля от ставки). */
  intermediaryCommissionRate: z.number().min(0).max(1),
});

export type Balance = z.infer<typeof balanceSchema>;
