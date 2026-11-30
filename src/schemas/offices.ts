import { z } from 'zod';
import { effectSchema, i18nKeySchema, idSchema, requiresSchema } from './common';

/** Уровень офиса: от стола в апачи до своего здания. Уровни идут подряд с 1. */
export const officeLevelSchema = z.object({
  id: idSchema,
  level: z.number().int().min(1),
  nameKey: i18nKeySchema,
  /** Рабочих мест для сотрудников. */
  seats: z.number().int().min(0),
  /** Сколько предметов мебели помещается. */
  furnitureSlots: z.number().int().min(0),
  /** Аренда за игровой день, йены. */
  rentPerDay: z.number().int().min(0),
  /** Сколько стоит переезд на этот уровень. */
  upgradeCost: z.number().int().min(0),
  requires: requiresSchema,
});
export const officesSchema = z
  .array(officeLevelSchema)
  .min(1)
  .refine((l) => l.every((o, i) => o.level === i + 1), { message: 'levels must be 1..n without gaps, in order' });

/** Мебель: покупается один раз, занимает слот, даёт эффекты через core/effects.ts. */
export const furnitureSchema = z.object({
  id: idSchema,
  nameKey: i18nKeySchema,
  descKey: i18nKeySchema,
  cost: z.number().int().positive(),
  effects: z.array(effectSchema).min(1),
  requires: requiresSchema,
});
export const furnitureListSchema = z.array(furnitureSchema).min(1);

export type OfficeLevel = z.infer<typeof officeLevelSchema>;
export type Furniture = z.infer<typeof furnitureSchema>;

export const officeStateSchema = z.object({
  level: z.number().int().min(1),
  /** id купленной мебели (каждый предмет один раз). */
  furniture: z.array(idSchema),
  /** Последний игровой день, за который уплачена аренда. */
  paidThroughDay: z.number().int().min(-1),
});
export type OfficeState = z.infer<typeof officeStateSchema>;
