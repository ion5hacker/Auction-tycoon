import { z } from 'zod';
import { i18nKeySchema, idSchema, requiresSchema } from './common';

/**
 * «Совет дня» Гэна на «Офисе»: короткая фраза о механике. `requires` — когда совет уместен (контейнер — с ранга 2,
 * филиал — с ранга 5): совет о том, чего ещё нет, только сбивает.
 */
export const tipSchema = z.object({
  id: idSchema,
  textKey: i18nKeySchema,
  requires: requiresSchema.optional(),
});
export const tipsSchema = z.array(tipSchema).min(2);
export type Tip = z.infer<typeof tipSchema>;
