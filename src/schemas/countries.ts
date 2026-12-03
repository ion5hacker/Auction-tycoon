import { z } from 'zod';
import { i18nKeySchema, idSchema, requiresSchema } from './common';
import { carClassSchema } from './cars';

export const countrySchema = z.object({
  id: idSchema,
  nameKey: i18nKeySchema,
  /** «в Россию» — фраза направления (винительный падеж) и «в России» — местонахождения (предложный). */
  nameToKey: i18nKeySchema,
  nameInKey: i18nKeySchema,
  /** Код валюты ISO 4217 (формат цен дилеров — Этап 3). */
  currency: z.string().regex(/^[A-Z]{3}$/),
  /** Классы машин, которые страна берёт. */
  wantedClasses: z.array(carClassSchema).min(1),
  /** Предпочтительный возраст машины, лет. Вне диапазона цена падает. */
  preferredAgeYears: z.object({ min: z.number().min(0), max: z.number().min(0) }),
  /** Базовое время доставки, минуты реального времени. */
  baseShippingMinutes: z.number().positive(),
  /** Куда на карте плывут суда: условная точка в море в направлении страны, км (система координат портов). */
  mapPos: z.object({ x: z.number(), y: z.number() }),
  /** Порты, из которых возят в эту страну. */
  ports: z.array(idSchema).min(1),
  /** Фрахт до страны на стандартном перевозчике, йены (перегон до порта — отдельно, см. `core/logistics/quote.ts`). */
  freightFee: z.number().int().min(0),
  /** Ввозная пошлина, доля от цены. */
  dutyRate: z.number().min(0).max(1),
  /** Страна берёт только машины не моложе этого возраста, лет (США и Великобритания — правило 25 лет). */
  minAgeYears: z.number().int().min(0).optional(),
  /** Страна берёт только машины не старше этого возраста, лет (Кения — правило 8 лет). */
  maxAgeYears: z.number().int().min(0).optional(),
  requires: requiresSchema,
});
export const countriesSchema = z.array(countrySchema).min(1);

export type Country = z.infer<typeof countrySchema>;
