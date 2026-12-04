import { z } from 'zod';
import { biddingStateSchema, purchaseSchema } from './bidding';
import { carSchema } from './garage';
import { fxStateSchema } from './currencies';
import { loansStateSchema } from './banks';
import { perksStateSchema } from './perks';
import { officeStateSchema } from './offices';
import { eventsStateSchema } from './events';
import { questsStateSchema } from './quests';
import { rivalsStateSchema } from './rivals';
import { achievementsStateSchema, collectionStateSchema } from './achievements';
import { tendersStateSchema } from './tenders';
import { ownedStateSchema } from './common';
import { lotSchema } from './lot';
import { crewStateSchema, staffStateSchema } from './staff';
import { containersStateSchema } from './containers';
import { storyStateSchema } from './story';
import { contractsStateSchema } from './contracts';
import { marketStateSchema } from './market';
import { ledgerEntrySchema, ordersStateSchema, receivableSchema, salesStateSchema } from './sales';

/** Форма GameState текущей версии. Проверяется после миграции, до попадания в игру. */
export const gameStateSchema = z.object({
  version: z.number().int().min(1),
  seed: z.string(),
  rng: z.number().int().min(0),
  clock: z.object({ gameMs: z.number().min(0), lastRealMs: z.number().min(0), rewindDebtMs: z.number().min(0) }),
  money: z.number().int(),
  level: z.number().int().min(1),
  xp: z.number().min(0),
  rank: z.number().int().min(1).max(6),
  reputation: z.number(),
  bidding: biddingStateSchema,
  purchases: z.array(purchaseSchema),
  garage: z.array(carSchema),
  sales: salesStateSchema,
  ledger: z.array(ledgerEntrySchema),
  staff: staffStateSchema,
  office: officeStateSchema,
  perks: perksStateSchema,
  loans: loansStateSchema,
  fx: fxStateSchema,
  trust: z.record(z.string(), z.number().min(0)),
  receivables: z.array(receivableSchema),
  orders: ordersStateSchema,
  contracts: contractsStateSchema,
  events: eventsStateSchema,
  quests: questsStateSchema,
  rivals: rivalsStateSchema,
  tutorial: z.object({ skipped: z.boolean(), reached: z.number().int().min(0) }),
  tenders: tendersStateSchema,
  warehouses: ownedStateSchema,
  fleet: ownedStateSchema,
  branches: ownedStateSchema,
  story: storyStateSchema,
  market: marketStateSchema,
  collection: collectionStateSchema,
  achievements: achievementsStateSchema,
  bankruptcy: z.object({ day: z.number().int(), debt: z.number().int() }).nullable(),
  crew: crewStateSchema,
  containers: containersStateSchema,
  halls: z.object({ joined: z.array(z.string()) }),
  bidder: z.object({
    orders: z.array(z.object({ lot: lotSchema, limit: z.number().int().min(0), placedAtMs: z.number() })),
  }),
});
