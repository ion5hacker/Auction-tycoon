import { z } from 'zod';
import { i18nKeySchema, idSchema, requiresSchema } from './common';

/** Банк: ставка за игровой день, срок, лимит растёт с уровнем игрока. Условие входа — `requires`. */
export const bankSchema = z.object({
  id: idSchema,
  nameKey: i18nKeySchema,
  /** Доля от основного долга, которая начисляется как процент за игровой день. */
  interestPerDay: z.number().positive().max(0.5),
  /** Через сколько игровых дней кредит нужно вернуть. */
  termDays: z.number().int().positive(),
  /** Максимальный долг в банке: `limitBase + limitPerLevel × (уровень − 1)`, йены. */
  limitBase: z.number().int().positive(),
  limitPerLevel: z.number().int().min(0),
  requires: requiresSchema,
});
export const banksSchema = z.array(bankSchema).min(1);
export type Bank = z.infer<typeof bankSchema>;

export const loanSchema = z.object({
  /** `loan-N`; уникален. */
  id: z.string(),
  bankId: idSchema,
  /** Текущий основной долг (с капитализированными процентами), йены. */
  principal: z.number().int().min(1),
  takenAtMs: z.number(),
  /** Игровой день, до конца которого кредит нужно вернуть без штрафа. */
  dueDay: z.number().int(),
});
export const loansStateSchema = z.object({
  items: z.array(loanSchema),
  /** Сколько кредитов взято за всю игру (для уникальных id). */
  taken: z.number().int().min(0),
  /** Последний игровой день, за который начислены проценты. */
  paidThroughDay: z.number().int().min(-1),
});
export type Loan = z.infer<typeof loanSchema>;
export type LoansState = z.infer<typeof loansStateSchema>;
