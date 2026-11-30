import { z } from 'zod';
import { i18nKeySchema, idSchema } from './common';

/**
 * Замечание инспектора из аукционного листа. Без переводчика игрок видит `jaKey` (японский текст),
 * с переводчиком — `textKey`. `when` — при каком скрытом состоянии лота оно может выпасть:
 * `hidden_bad` — машина хуже оценки (подсказка; у чистой машины бывает ложной тревогой),
 * `hidden_good` — лучше оценки, `any` — нейтральный шум.
 */
export const remarkSchema = z.object({
  id: idSchema,
  textKey: i18nKeySchema,
  jaKey: i18nKeySchema,
  when: z.enum(['any', 'hidden_bad', 'hidden_good']),
  signal: z.enum(['neutral', 'warning', 'good']),
  weight: z.number().positive(),
});
export const remarksSchema = z.array(remarkSchema).min(1);

export type Remark = z.infer<typeof remarkSchema>;
