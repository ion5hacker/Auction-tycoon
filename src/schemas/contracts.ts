import { z } from 'zod';
import { i18nKeySchema, idSchema, requiresSchema } from './common';

/**
 * Крупный контракт (эндгейм, ранг 6): клиент через дилера страны заказывает партию — `count` машин из `classes`
 * с оценкой от `minGrade` (и не старше `maxAgeYears`) за `days` дней. Залог `deposit` — при принятии; репутация
 * `reputation` — за выполнение. Страна — страна дилера. `requires` — когда клиент вообще приходит (репутация, ранг).
 */
export const contractTemplateSchema = z.object({
  id: idSchema,
  nameKey: i18nKeySchema,
  descKey: i18nKeySchema,
  dealerId: idSchema,
  classes: z.array(z.string()).min(1),
  count: z.number().int().min(2),
  minGrade: z.string(),
  maxAgeYears: z.number().int().min(0).optional(),
  days: z.number().int().min(1),
  deposit: z.number().int().min(0),
  reputation: z.number().int().min(0),
  requires: requiresSchema,
});
export const contractTemplatesSchema = z.array(contractTemplateSchema).min(1);
export type ContractTemplate = z.infer<typeof contractTemplateSchema>;

/** Контракт в сейве (v48): предложенный (`accepted: false`, ждёт до `buyByMs`) или принятый (срок `deadlineMs`). */
export const contractSchema = z.object({
  id: z.string(),
  templateId: z.string(),
  offeredAtMs: z.number(),
  buyByMs: z.number(),
  accepted: z.boolean(),
  /** 0, пока не принят. */
  deadlineMs: z.number(),
  delivered: z.number().int().min(0),
  /** Выплачено за сданные машины, иены (от этой суммы — бонус за выполнение). */
  earned: z.number().int().min(0),
  /** Машины, которые клиент осмотрел и не взял: второй раз их не предлагают. */
  rejected: z.array(z.string()).optional(),
});
export type Contract = z.infer<typeof contractSchema>;

/** Контракты в сейве: предложенные и принятые, счётчик id, день последнего предложения (ритм — `balance.contracts.everyDays`). */
export const contractsStateSchema = z.object({ list: z.array(contractSchema), nextId: z.number().int().min(1), lastOfferDay: z.number().int() });
export type ContractsState = z.infer<typeof contractsStateSchema>;
