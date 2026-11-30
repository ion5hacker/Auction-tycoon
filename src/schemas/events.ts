import { z } from 'zod';
import { effectSchema, i18nKeySchema, idSchema } from './common';

/**
 * Мировое событие. Действует `days` игровых дней: `effects` — пока активно (через core/effects.ts),
 * `fxShock` — разовый скачок курса в день начала (дальше курс возвращается обычным дрейфом),
 * `closesHall` — зал не проводит торги.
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
});
export const eventsSchema = z
  .array(eventSchema)
  .min(1)
  .refine((l) => l.every((e) => e.days.min <= e.days.max), { message: 'days.min must be <= max' });
export type WorldEvent = z.infer<typeof eventSchema>;

export const activeEventSchema = z.object({ id: z.string(), startMs: z.number(), endMs: z.number() });
export const eventsStateSchema = z.object({ active: z.array(activeEventSchema), generatedThroughDay: z.number().int() });
export type ActiveEvent = z.infer<typeof activeEventSchema>;
export type EventsState = z.infer<typeof eventsStateSchema>;
