import { z } from 'zod';
import { i18nKeySchema, idSchema } from './common';

/**
 * Соперник: постоянный именованный покупатель. Садится за торги лота с шансом (выше на любимых классах),
 * торгуется агрессивно и готов заплатить больше обычных покупателей на `limitBonus` от рыночной цены.
 * У соперника свой кошелёк: тратится на выигранные лоты (и на покупки вне глаз игрока), пополняется каждый игровой день.
 */
export const rivalSchema = z.object({
  id: idSchema,
  nameKey: i18nKeySchema,
  traitKey: i18nKeySchema,
  /** 0 — осторожный, 1 — отвечает на ставки почти сразу. */
  aggression: z.number().min(0).max(1),
  /** Надбавка к верхней границе лимита обычных покупателей, доля рыночной цены. */
  limitBonus: z.number().min(0).max(0.5),
  favoriteClasses: z.array(z.string()).min(1),
  /** Кошелёк, йены: стартовый, пополнение за игровой день, потолок. */
  budget: z.object({ start: z.number().int().min(0), daily: z.number().int().min(0), cap: z.number().int().min(1) }),
  /** Сколько машин в день соперник самое большее покупает на торгах, где игрока нет. */
  buysPerDay: z.number().int().min(0).max(5),
});
export const rivalsSchema = z.array(rivalSchema).min(1);
export type Rival = z.infer<typeof rivalSchema>;

/** Счёт соперника (v40): выигрыши всего, траты, сколько увёл у игрока, сколько раз игрок его обошёл, кошелёк. */
export const rivalStatSchema = z.object({
  wins: z.number().int().min(0),
  spent: z.number().int().min(0),
  taken: z.number().int().min(0),
  beaten: z.number().int().min(0),
  budget: z.number().int().min(0),
});
/**
 * Соперники в сейве (v40): счёт по id; день, по который кошельки пополнены (-1 — соперники ещё не открыты);
 * память — модели последних выигранных игроком лотов (на них соперники охотятся).
 */
export const rivalsStateSchema = z.object({
  stats: z.record(z.string(), rivalStatSchema),
  day: z.number().int(),
  recent: z.array(z.string()),
});
export type RivalStat = z.infer<typeof rivalStatSchema>;
export type RivalsState = z.infer<typeof rivalsStateSchema>;
