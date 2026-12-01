import { z } from 'zod';
import { effectSchema, i18nKeySchema, idSchema, requiresSchema } from './common';

/** Роль сотрудника. Способности роли (биддер торгует по поручениям, переводчик открывает замечания) читают её системы по id или полям. */
export const staffRoleSchema = z.object({
  id: idSchema,
  nameKey: i18nKeySchema,
  descKey: i18nKeySchema,
  /** Зарплата за игровой день, йены. */
  salaryPerDay: z.number().int().positive(),
  /** Разовая плата при найме, йены. */
  hireFee: z.number().int().min(0),
  /** Сколько лотов роль ведёт одновременно по поручениям (биддеры); у нескольких биддеров складывается. Нет — 0. */
  parallelLots: z.number().int().min(0).optional(),
  /** Постоянные бонусы роли (проходят через core/effects.ts). */
  effects: z.array(effectSchema),
  requires: requiresSchema,
  /**
   * Обучение: до какого уровня, цена и срок (игровые дни) — умножаются на текущий уровень.
   * Нет — роль не обучается. Пока учится, сотрудник не работает (эффекты и способности выключены), зарплата идёт.
   */
  training: z.object({ maxLevel: z.number().int().min(2), cost: z.number().int().min(0), days: z.number().positive() }).optional(),
  /** Бонусы за каждый уровень выше первого: мод × (уровень − 1). */
  perLevel: z.array(effectSchema).optional(),
  /** Сколько лотов добавляет каждый уровень выше первого (биддер 2-го уровня ведёт два лота). */
  parallelLotsPerLevel: z.number().int().min(0).optional(),
  /** Роль больше не нанимается (заменена уровнями другой); уже нанятые работают как прежде. id не удаляются. */
  retired: z.boolean().optional(),
});
export const staffSchema = z.array(staffRoleSchema).min(1);

/** Черта характера: у сотрудника 1–2 случайные, влияют эффектами. */
export const traitSchema = z.object({
  id: idSchema,
  nameKey: i18nKeySchema,
  /** Вес при выпадении. */
  weight: z.number().positive(),
  effects: z.array(effectSchema),
});
export const traitsSchema = z.array(traitSchema).min(1);

export type StaffRole = z.infer<typeof staffRoleSchema>;
export type Trait = z.infer<typeof traitSchema>;

/** Нанятый сотрудник (в GameState). */
export const employeeSchema = z.object({
  /** `${roleId}-${номер найма}`; уникален. */
  id: z.string(),
  roleId: idSchema,
  level: z.number().int().min(1),
  traits: z.array(idSchema),
  hiredAtMs: z.number(),
  /** На обучении до этого момента (v34); null — работает. */
  trainingUntilMs: z.number().nullable(),
  /** Усталость 0–100 (v35): копится от перегрузки, снимается спокойными днями и отпуском. */
  fatigue: z.number().min(0).max(100),
  /** В отпуске до этого момента (v35); null — работает. Пока отдыхает — не работает, зарплата идёт. */
  restUntilMs: z.number().nullable(),
});
/** Нагрузка открытого игрового дня (v35): закрывается на тике в начале следующего дня и раздаётся биддерам. */
export const staffLoadSchema = z.object({
  /** Игровой день, за который копится нагрузка; −1 — ещё не открыт. */
  day: z.number().int().min(-1),
  /** Сколько поручений взяли биддеры за этот день. */
  lots: z.number().int().min(0),
  /** Сколько поручений сгорело (день кончился, а очередь не дошла). */
  overdue: z.number().int().min(0),
});
export const staffStateSchema = z.object({
  hired: z.array(employeeSchema),
  /** Сколько сотрудников нанято за всю игру (для уникальных id). */
  hiredTotal: z.number().int().min(0),
  /** Последний игровой день, за который выплачена зарплата. */
  paidThroughDay: z.number().int().min(-1),
  load: staffLoadSchema,
});
export type Employee = z.infer<typeof employeeSchema>;
export type StaffState = z.infer<typeof staffStateSchema>;
export type StaffLoad = z.infer<typeof staffLoadSchema>;
