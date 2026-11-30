import { z } from 'zod';
import { i18nKeySchema, idSchema } from './common';

export const makerSchema = z.object({
  id: idSchema,
  nameKey: i18nKeySchema,
});
export const makersSchema = z.array(makerSchema).min(1);

export type Maker = z.infer<typeof makerSchema>;
