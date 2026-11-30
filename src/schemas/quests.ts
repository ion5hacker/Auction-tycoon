import { z } from 'zod';
import { i18nKeySchema, idSchema, requiresSchema } from './common';

/** Ежедневное задание: сделать `goal` раз событие `event` за игровой день. Награда выдаётся сразу по выполнении. */
export const questSchema = z.object({
  id: idSchema,
  nameKey: i18nKeySchema,
  event: z.enum(['lot.won', 'car.sold', 'order.done']),
  /** Только для `car.sold`: считать лишь продажи с прибылью. */
  profitable: z.boolean().optional(),
  goal: z.number().int().positive(),
  reward: z.object({ money: z.number().int().min(0), xp: z.number().int().min(0) }),
  requires: requiresSchema.optional(),
});
export const questsSchema = z.array(questSchema).min(1);
export type Quest = z.infer<typeof questSchema>;

export const questProgressSchema = z.object({ id: z.string(), progress: z.number().int().min(0), done: z.boolean() });
export const questsStateSchema = z.object({ day: z.number().int(), active: z.array(questProgressSchema) });
export type QuestProgress = z.infer<typeof questProgressSchema>;
export type QuestsState = z.infer<typeof questsStateSchema>;
