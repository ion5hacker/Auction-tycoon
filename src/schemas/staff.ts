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
  /**
   * Работа, которую сотрудник делает сам (core/crew): `buy` — ставит поручения по правилу закупки, `sell` — продаёт прибывшие
   * машины в своей стране, `ship` — оплачивает покупки и отправляет машины, `treasury` — гасит кредиты в срок.
   * `perDay` — сколько дел за игровой день, `perDayPerLevel` — прибавка за каждый уровень выше первого.
   */
  work: z.object({ kind: z.enum(['buy', 'sell', 'ship', 'treasury']), perDay: z.number().int().min(1), perDayPerLevel: z.number().int().min(0).optional() }).optional(),
  /** Эффекты роли считаются не больше чем у стольких сотрудников (сильнейших); нет — у всех. */
  stackLimit: z.number().int().min(1).optional(),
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


/** Правило закупщика: зал, классы (пусто — любые), оценка не ниже, предел ставки и маржа, которую он оставляет себе. */
export const buyTaskSchema = z.object({
  kind: z.literal('buy'),
  hallId: idSchema,
  classes: z.array(z.string()),
  minGrade: z.string(),
  maxPrice: z.number().int().min(0),
  margin: z.number().min(0).max(0.9),
});
/** Задание агента: страна и маржа, ниже которой он не продаёт (доля от затрат на машину). */
export const sellTaskSchema = z.object({ kind: z.literal('sell'), countryId: idSchema, minMargin: z.number().min(-0.5).max(1) });
export const crewTaskSchema = z.discriminatedUnion('kind', [buyTaskSchema, sellTaskSchema]);
export type BuyTask = z.infer<typeof buyTaskSchema>;
export type SellTask = z.infer<typeof sellTaskSchema>;
export type CrewTask = z.infer<typeof crewTaskSchema>;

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
  /** Задание закупщика или агента (v43); у остальных ролей нет. */
  task: crewTaskSchema.optional(),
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

/** Вид сделанного штатом (v46): поручение на лот, оплата выигранного, отправка, продажа, погашение кредита. */
export const crewWorkSchema = z.enum(['order', 'pay', 'ship', 'sell', 'repay']);
export type CrewWork = z.infer<typeof crewWorkSchema>;
const count = z.number().int().min(0);
/** Запись ленты дел штата (v46): кто, что и с какой машиной. */
export const crewLogEntrySchema = z.object({ atMs: z.number(), employeeId: z.string(), roleId: idSchema, work: crewWorkSchema, modelId: idSchema.optional() });
export type CrewLogEntry = z.infer<typeof crewLogEntrySchema>;
/**
 * Работа штата за день (v43): сколько дел сделал каждый сотрудник в игровой день `day` (лимит роли), итоги дня по видам
 * и короткая лента последних дел (v46) — для «Сводки дня» и «Штата».
 */
export const crewStateSchema = z.object({
  day: z.number().int().min(-1),
  done: z.record(z.string(), count),
  work: z.object({ order: count, pay: count, ship: count, sell: count, repay: count }),
  log: z.array(crewLogEntrySchema),
});
export type CrewState = z.infer<typeof crewStateSchema>;
