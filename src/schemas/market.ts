import { z } from 'zod';

/**
 * Насыщение рынка (v31): «запас» модели в стране по ключу `страна:модель` — сколько машин недавно завезено.
 * Хранится значение и игровой день записи; тает экспоненциально и пересчитывается по прошедшим дням при чтении.
 */
export const marketStateSchema = z.object({
  stock: z.record(z.string(), z.object({ v: z.number().min(0), day: z.number().int() })),
});
export type MarketState = z.infer<typeof marketStateSchema>;
