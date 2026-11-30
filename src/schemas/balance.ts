import { z } from 'zod';

export const balanceSchema = z.object({
  startMoney: z.number().int().min(0),
  /** Лимит офлайн-прогресса, часы. */
  maxOfflineHours: z.number().positive(),
  /** Опыт, нужный для перехода на уровень N (индекс 0 = уровень 2). */
  xpCurve: z.array(z.number().int().positive()).min(1),
  /** Автосейв не чаще, чем раз в N мс. */
  autosaveThrottleMs: z.number().int().positive(),
});

export type Balance = z.infer<typeof balanceSchema>;
