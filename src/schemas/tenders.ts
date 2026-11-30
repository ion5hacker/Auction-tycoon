import { z } from 'zod';
import { lotSchema } from './lot';

/** Заявка игрока на лот тендерного зала: одна закрытая цена, итоги — в конце дня торгов. */
export const tenderBidSchema = z.object({
  lot: lotSchema,
  /** Заявленная цена лота. */
  amount: z.number().int().positive(),
  /** Полная стоимость покупки по ней (со сборами), зарезервирована в деньгах до итогов. */
  cost: z.number().int().positive(),
  /** Параметры сборов на момент подачи (итог считается по ним). */
  costs: z.object({ flat: z.number(), rate: z.number(), recycle: z.number(), commission: z.number() }),
  placedAtMs: z.number(),
});
export const tendersStateSchema = z.object({ bids: z.array(tenderBidSchema) });
export type TenderBid = z.infer<typeof tenderBidSchema>;
export type TendersState = z.infer<typeof tendersStateSchema>;
