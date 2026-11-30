import { z } from 'zod';
import { i18nKeySchema, idSchema } from './common';

/**
 * Соперник: постоянный именованный покупатель. Садится за торги лота с шансом (выше на любимых классах),
 * торгуется агрессивно и готов заплатить больше обычных покупателей на `limitBonus` от рыночной цены.
 */
export const rivalSchema = z.object({
  id: idSchema,
  nameKey: i18nKeySchema,
  traitKey: i18nKeySchema,
  /** 0 — осторожный, 1 — отвечает на ставки почти сразу. */
  aggression: z.number().min(0).max(1),
  /** Надбавка к верхней границе лимита обычных покупателей, доля рыночной цены. */
  limitBonus: z.number().min(0).max(0.5),
  favoriteClasses: z.array(z.string()).min(1),
});
export const rivalsSchema = z.array(rivalSchema).min(1);
export type Rival = z.infer<typeof rivalSchema>;

export const rivalStatSchema = z.object({ wins: z.number().int().min(0), spent: z.number().int().min(0) });
export const rivalsStateSchema = z.record(z.string(), rivalStatSchema);
export type RivalStat = z.infer<typeof rivalStatSchema>;
