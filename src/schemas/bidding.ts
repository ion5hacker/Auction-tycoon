import { z } from 'zod';
import { lotSchema } from './lot';

const npcSchema = z.object({
  id: z.string(),
  limit: z.number(),
  aggression: z.number().min(0).max(1),
  nextBidAt: z.number().nullable(),
});

export const liveSessionSchema = z.object({
  lot: lotSchema,
  bidStep: z.number().int().positive(),
  resetMs: z.number().positive(),
  costs: z.object({ flat: z.number(), rate: z.number(), recycle: z.number(), commission: z.number() }),
  price: z.number().int().min(0),
  leader: z.string().nullable(),
  bids: z.number().int().min(0),
  startedAtMs: z.number(),
  endsAtMs: z.number(),
  npcs: z.array(npcSchema),
  rng: z.number().int().min(0),
});

export const lotResultSchema = z.object({
  status: z.enum(['won', 'lost', 'unsold', 'reserve_not_met']),
  price: z.number().int().min(0),
  leader: z.string().nullable(),
  endedAtMs: z.number(),
});

export const purchaseSchema = z.object({
  lot: lotSchema,
  price: z.number().int().min(0),
  cost: z.number().int().min(0),
  paid: z.boolean(),
  wonAtMs: z.number(),
});

export const biddingStateSchema = z.object({
  session: liveSessionSchema.nullable(),
  results: z.record(z.string(), lotResultSchema),
});
