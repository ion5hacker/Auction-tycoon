import { z } from 'zod';
import { effectSchema, i18nKeySchema, idSchema, requiresSchema } from './common';

/**
 * Свой склад в порту: покупается один раз, платит аренду каждый игровой день, а пока он есть, в этом порту
 * действуют его эффекты (порт `portId` подставляется автоматически, как у остальных эффектов — через core/effects.ts).
 */
export const warehouseSchema = z.object({
  id: idSchema,
  portId: idSchema,
  nameKey: i18nKeySchema,
  descKey: i18nKeySchema,
  buyCost: z.number().int().positive(),
  rentPerDay: z.number().int().min(0),
  effects: z.array(effectSchema),
  requires: requiresSchema,
});
export const warehousesSchema = z.array(warehouseSchema).min(1);
export type Warehouse = z.infer<typeof warehouseSchema>;

export const warehousesStateSchema = z.object({ owned: z.array(z.string()), paidThroughDay: z.number().int() });
export type WarehousesState = z.infer<typeof warehousesStateSchema>;
