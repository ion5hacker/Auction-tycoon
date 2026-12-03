import { z } from 'zod';
import { lotSchema } from './lot';

export const shipmentSchema = z.object({
  countryId: z.string(),
  portId: z.string(),
  carrierId: z.string(),
  departedAtMs: z.number(),
  arrivesAtMs: z.number(),
  fee: z.number().int().min(0),
  /** Груз застрахован (v32): повреждение в пути возмещается. */
  insured: z.boolean(),
  /** Хранение в Японии, оплаченное при отправке (v44). */
  storage: z.number().int().min(0).optional(),
});

export const carSchema = z.object({
  id: z.string(),
  lot: lotSchema,
  price: z.number().int().min(0),
  cost: z.number().int().min(0),
  boughtAtMs: z.number(),
  damage: z.number().min(0).max(1),
  status: z.enum(['in_garage', 'shipping', 'arrived']),
  /** Задержана таможней (v33): до какого момента и штраф за немедленный выпуск; null — свободна. */
  seized: z.object({ untilMs: z.number(), fine: z.number().int().min(0) }).nullable(),
  /** В ремонте (v39). */
  repair: z.object({ kind: z.enum(['grade', 'damage']), untilMs: z.number() }).optional(),
  idleSinceMs: z.number().optional(),
  shipment: shipmentSchema.nullable(),
});
