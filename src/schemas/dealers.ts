import { z } from 'zod';
import { i18nKeySchema, idSchema } from './common';

export const dealerSchema = z.object({
  id: idSchema,
  nameKey: i18nKeySchema,
  /** Короткое описание характера. */
  traitKey: i18nKeySchema,
  countryId: idSchema,
  /** Больше этой суммы за одну машину дилер не платит, йены. */
  budget: z.number().int().positive(),
  /** Шанс, что дилер найдёт скрытое состояние машины и сбавит цену (0–1). */
  nitpick: z.number().min(0).max(1),
});
export const dealersSchema = z.array(dealerSchema).min(1);

export type Dealer = z.infer<typeof dealerSchema>;
