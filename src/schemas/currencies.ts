import { z } from 'zod';
import { i18nKeySchema } from './common';

/**
 * Валюта. Курс — «иен за единицу валюты». Базовый курс — к нему тянет дрейф; волатильность — доля за игровой день.
 * `askStep` — шаг цены в торге с дилером в этой валюте (≈ 1000 ¥ по базовому курсу), в единицах валюты.
 */
export const currencySchema = z.object({
  id: z.string().regex(/^[A-Z]{3}$/),
  nameKey: i18nKeySchema,
  baseRate: z.number().positive(),
  volatility: z.number().min(0).max(0.3),
  askStep: z.number().int().positive(),
});
export const currenciesSchema = z
  .array(currencySchema)
  .min(1)
  .refine((l) => l.some((c) => c.id === 'JPY' && c.baseRate === 1 && c.volatility === 0), { message: 'JPY must exist with baseRate 1 and no volatility' });
export type Currency = z.infer<typeof currencySchema>;

export const fxStateSchema = z.object({
  /** Текущие курсы: код валюты → иен за единицу. */
  rates: z.record(z.string(), z.number().positive()),
  /** Курсы вчера (для стрелки тренда). */
  prev: z.record(z.string(), z.number().positive()),
  /** Последний игровой день, за который курсы пересчитаны. */
  paidThroughDay: z.number().int().min(0),
});
export type FxState = z.infer<typeof fxStateSchema>;
