import { z } from 'zod';
import { lotSchema } from './lot';

const npcSchema = z.object({
  id: z.string(),
  limit: z.number(),
  aggression: z.number().min(0).max(1),
  nextBidAt: z.number().nullable(),
});

const costsSchema = z.object({ flat: z.number(), rate: z.number(), recycle: z.number(), commission: z.number() });

const bidBySchema = z.enum(['player', 'bidder']);

export const liveSessionSchema = z.object({
  lot: lotSchema,
  by: bidBySchema,
  dropped: z.boolean(),
  bidStep: z.number().int().positive(),
  resetMs: z.number().positive(),
  costs: costsSchema,
  price: z.number().int().min(0),
  leader: z.string().nullable(),
  bids: z.number().int().min(0),
  startedAtMs: z.number(),
  endsAtMs: z.number(),
  npcs: z.array(npcSchema),
  autoBid: z.object({ limit: z.number(), nextBidAt: z.number().nullable() }).nullable(),
  rng: z.number().int().min(0),
});

const negotiationSchema = z.object({
  lot: lotSchema,
  bidStep: z.number().int().positive(),
  costs: costsSchema,
  roundsLeft: z.number().int().min(0),
  counter: z.number().int().nullable(),
  expiresAtMs: z.number(),
  rng: z.number().int().min(0),
});

export const lotResultSchema = z.object({
  status: z.enum(['won', 'lost', 'unsold', 'reserve_not_met']),
  by: bidBySchema,
  price: z.number().int().min(0),
  leader: z.string().nullable(),
  endedAtMs: z.number(),
  negotiation: negotiationSchema.optional(),
});

export const purchaseSchema = z.object({
  lot: lotSchema,
  price: z.number().int().min(0),
  cost: z.number().int().min(0),
  wonAtMs: z.number(),
});

export const biddingStateSchema = z.object({
  sessions: z.array(liveSessionSchema),
  results: z.record(z.string(), lotResultSchema),
});
