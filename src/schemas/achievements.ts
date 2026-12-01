import { z } from 'zod';
import { i18nKeySchema, idSchema } from './common';

/**
 * Что измеряет цель достижения. Значения считает `core/achievements/progress.ts` по состоянию игры:
 * deals — закрыто сделок; profit — прибыль за всё время; bestDeal — прибыль лучшей сделки; models — разных моделей продано;
 * countries — в скольких странах продавал; collection — разных моделей в гараже-коллекции; rank — ранг компании;
 * rivalsBeaten — сколько раз обошёл соперников; halls — в скольких залах аккредитован; staff — сотрудников в штате.
 */
export const GOAL_KINDS = ['deals', 'profit', 'bestDeal', 'models', 'countries', 'collection', 'rank', 'rivalsBeaten', 'halls', 'staff'] as const;
export const goalKindSchema = z.enum(GOAL_KINDS);
export type GoalKind = z.infer<typeof goalKindSchema>;

/**
 * Достижение: цель «показатель ≥ target». `legacy` — большая цель империи («наследие Гэна»):
 * когда выполнены все такие цели, играет финальная сцена.
 */
export const achievementSchema = z.object({
  id: idSchema,
  nameKey: i18nKeySchema,
  descKey: i18nKeySchema,
  goal: z.object({ kind: goalKindSchema, target: z.number().int().min(1) }),
  legacy: z.boolean().default(false),
});
export const achievementsSchema = z.array(achievementSchema).min(1);
export type Achievement = z.infer<typeof achievementSchema>;

/** Запись о сделке для статистики: какая машина, куда и с какой прибылью. */
export const dealRecordSchema = z.object({ carId: z.string(), modelId: z.string(), countryId: z.string(), profit: z.number().int() });
export type DealRecord = z.infer<typeof dealRecordSchema>;

/**
 * Достижения в сейве (v41): выполненные, наследие завершено, и статистика, которую журнал продаж не хранит вечно
 * (он ограничен): лучшая сделка, самая дорогая ошибка, проданные модели и страны.
 */
export const achievementsStateSchema = z.object({
  done: z.array(z.string()),
  legacyDone: z.boolean(),
  best: dealRecordSchema.nullable(),
  worst: dealRecordSchema.nullable(),
  models: z.array(z.string()),
  countries: z.array(z.string()),
});
export type AchievementsState = z.infer<typeof achievementsStateSchema>;

/** Машина в гараже-коллекции: оставлена себе вместо продажи (v41). */
export const keptCarSchema = z.object({
  carId: z.string(),
  modelId: z.string(),
  year: z.number().int(),
  grade: z.string(),
  cost: z.number().int().min(0),
  keptAtMs: z.number(),
});
export const collectionStateSchema = z.object({ cars: z.array(keptCarSchema) });
export type KeptCar = z.infer<typeof keptCarSchema>;
export type CollectionState = z.infer<typeof collectionStateSchema>;
