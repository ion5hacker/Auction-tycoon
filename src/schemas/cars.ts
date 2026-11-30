import { z } from 'zod';
import { i18nKeySchema, idSchema } from './common';

export const CAR_CLASSES = ['kei', 'hatch', 'sedan', 'minivan', 'suv', 'sport', 'truck'] as const;
export const carClassSchema = z.enum(CAR_CLASSES);

/** Модель машины. Конкретные лоты генерируются из модели + сид дня (см. PLAN, «Аукцион»). */
export const carModelSchema = z
  .object({
    id: idSchema,
    makerId: idSchema,
    nameKey: i18nKeySchema,
    class: carClassSchema,
    /** Годы выпуска (включительно). */
    yearFrom: z.number().int().min(1960),
    yearTo: z.number().int().min(1960),
    /** Рыночная цена в йенах новой машины (возраст 0, нормальный пробег, оценка 4, салон C). */
    basePrice: z.number().int().positive(),
    /** Вес редкости при генерации лотов: больше — чаще. */
    rarity: z.number().positive(),
    /** JDM-легенда: возрасту не дешевеет, а дорожает (коллекционная цена), см. `balance.market.legend`. */
    legend: z.boolean().optional(),
    /** Спрос по странам: countryId → множитель цены (1 = норма). */
    demand: z.record(idSchema, z.number().min(0).max(3)),
  })
  .refine((c) => c.yearFrom <= c.yearTo, { message: 'yearFrom must be <= yearTo', path: ['yearTo'] });
export const carsSchema = z.array(carModelSchema).min(1);

export type CarModel = z.infer<typeof carModelSchema>;
export type CarClass = z.infer<typeof carClassSchema>;
