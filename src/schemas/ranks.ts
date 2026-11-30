import { z } from 'zod';
import { i18nKeySchema, idSchema, requiresSchema } from './common';

/** Ранг компании: что нужно выполнить, чтобы его получить. Ранг 1 — стартовый, условий нет. */
export const rankSchema = z.object({
  id: idSchema,
  rank: z.number().int().min(1).max(6),
  nameKey: i18nKeySchema,
  requires: requiresSchema,
});
export const ranksSchema = z
  .array(rankSchema)
  .min(1)
  .refine((l) => l.every((r, i) => r.rank === i + 1), { message: 'ranks must go 1..N without gaps, in order' });
export type Rank = z.infer<typeof rankSchema>;
