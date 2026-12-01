import { z } from 'zod';
import { effectSchema, i18nKeySchema, idSchema } from './common';

/**
 * Мировое событие. Действует `days` игровых дней: `effects` — пока активно (через core/effects.ts; у эффекта может быть
 * страна или класс машин), `fxShock` — разовый скачок курса в день начала (дальше курс возвращается обычным дрейфом),
 * `closesHall` — зал не проводит торги. `months` — выпадает только в эти месяцы игрового календаря (сезонные).
 * С целью (хранится в активном событии): `vanishDealer` — дилер с самым большим долгом пропадает (долг списан, продать ему нельзя);
 * `poach` — конкурент переманивает лучшего сотрудника: удержать стоит `retainDays` его зарплат, не хватило денег — уходит.
 */
export const eventSchema = z.object({
  id: idSchema,
  nameKey: i18nKeySchema,
  textKey: i18nKeySchema,
  /** Вес выпадения. */
  weight: z.number().positive(),
  days: z.object({ min: z.number().int().positive(), max: z.number().int().positive() }),
  effects: z.array(effectSchema).optional(),
  fxShock: z.object({ currency: z.string().regex(/^[A-Z]{3}$/), mult: z.number().positive() }).optional(),
  closesHall: idSchema.optional(),
  months: z.array(z.number().int().min(1).max(12)).min(1).optional(),
  vanishDealer: z.literal(true).optional(),
  poach: z.object({ retainDays: z.number().positive() }).optional(),
});
export const eventsSchema = z
  .array(eventSchema)
  .min(1)
  .refine((l) => l.every((e) => e.days.min <= e.days.max), { message: 'days.min must be <= max' });
export type WorldEvent = z.infer<typeof eventSchema>;

/** Действующее событие; `target` (v38) — дилер или сотрудник, которого оно касается. */
export const activeEventSchema = z.object({ id: z.string(), startMs: z.number(), endMs: z.number(), target: z.string().optional() });
export const eventsStateSchema = z.object({ active: z.array(activeEventSchema), generatedThroughDay: z.number().int() });
export type EventsState = z.infer<typeof eventsStateSchema>;
