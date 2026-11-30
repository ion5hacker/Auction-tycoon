import { z } from 'zod';
import { i18nKeySchema, idSchema, requiresSchema } from './common';

export const auctionHallSchema = z.object({
  id: idSchema,
  nameKey: i18nKeySchema,
  /** Дни торгов, ISO: 1 = понедельник … 7 = воскресенье. */
  weekdays: z.array(z.number().int().min(1).max(7)).min(1),
  lotsPerDay: z.number().int().positive(),
  /** Сколько секунд идёт лот без ставок. */
  lotSeconds: z.object({ min: z.number().positive(), max: z.number().positive() }),
  /** Каждая ставка сбрасывает таймер до этого значения. */
  timerResetSeconds: z.number().positive(),
  /** Фиксированный шаг ставки, йены. */
  bidStep: z.number().int().positive(),
  /** Аукционный сбор покупателя: фикс + доля от ставки, йены. */
  buyerFeeFlat: z.number().int().min(0),
  buyerFeeRate: z.number().min(0).max(1),
  /** Рисайкл: платится при покупке, возвращается при экспорте. */
  recycleFee: z.number().int().min(0),
  /** Перегон до порта, йены. */
  transferFee: z.number().int().min(0),
  /** Членский взнос за открытие зала. */
  membershipFee: z.number().int().min(0),
  requires: requiresSchema,
});
export const auctionsSchema = z
  .array(auctionHallSchema)
  .min(1)
  .refine((a) => a.every((h) => h.lotSeconds.min <= h.lotSeconds.max), { message: 'lotSeconds.min must be <= max' });

export type AuctionHall = z.infer<typeof auctionHallSchema>;
