import { z } from 'zod';

const offerSchema = z.object({
  carId: z.string(),
  dealerId: z.string(),
  offer: z.number().int().min(0),
  ceiling: z.number().int().min(0),
  found: z.boolean(),
  roundsLeft: z.number().int().min(0),
  expiresAtMs: z.number(),
  rng: z.number().int().min(0),
});

const dealSchema = z.object({
  carId: z.string(),
  modelId: z.string(),
  dealerId: z.string(),
  countryId: z.string(),
  soldAtMs: z.number(),
  salePrice: z.number().int().min(0),
  cost: z.number().int().min(0),
  freight: z.number().int().min(0),
  profit: z.number().int(),
});

export const ledgerEntrySchema = z.object({
  atMs: z.number(),
  kind: z.enum(['purchase', 'freight', 'sale', 'salary', 'office', 'interest', 'loan']),
  amount: z.number().int(),
  carId: z.string(),
});

export const salesStateSchema = z.object({
  offers: z.record(z.string(), offerSchema),
  journal: z.array(dealSchema),
  stats: z.object({ deals: z.number().int().min(0), profit: z.number().int() }),
});
