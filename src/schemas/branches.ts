import { z } from 'zod';
import { effectSchema, i18nKeySchema, idSchema, requiresSchema } from './common';

/**
 * Филиал в стране дилеров: покупается один раз, платит аренду каждый игровой день; пока он есть, к дилерам этой
 * страны применяются его эффекты (страна `countryId` подставляется автоматически — через core/effects.ts).
 * Страна должна быть открыта: условия страны проверяются при покупке вместе с `requires` филиала.
 */
export const branchSchema = z.object({
  id: idSchema,
  countryId: idSchema,
  nameKey: i18nKeySchema,
  descKey: i18nKeySchema,
  buyCost: z.number().int().positive(),
  rentPerDay: z.number().int().min(0),
  effects: z.array(effectSchema),
  requires: requiresSchema,
});
export const branchesSchema = z.array(branchSchema).min(1);
export type Branch = z.infer<typeof branchSchema>;
