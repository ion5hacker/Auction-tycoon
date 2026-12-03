import { z } from 'zod';
import { i18nKeySchema, idSchema } from './common';
import { carClassSchema } from './cars';

export const dealerSchema = z.object({
  id: idSchema,
  nameKey: i18nKeySchema,
  /** Короткое описание характера. */
  traitKey: i18nKeySchema,
  countryId: idSchema,
  /** Больше этой суммы за одну машину дилер не платит, йены. */
  budget: z.number().int().positive(),
  /** Шанс, что дилер найдёт скрытое состояние машины и сбавит цену (0–1). */
  nitpick: z.number().min(0).max(1),
  /** Какую долю разрыва до потолка дилер добавляет после отказа: меньше — торгуется жёстче. */
  raiseShare: z.number().min(0.05).max(1),
  /** Через сколько игровых минут дилер платит после сделки (0 — сразу); доверие сокращает. */
  payDelayMinutes: z.number().min(0),
  /** Любимые классы машин: за них дилер даёт больше (`balance.sales.likedBonus`). */
  likes: z.array(carClassSchema).optional(),
});
export const dealersSchema = z.array(dealerSchema).min(1);

export type Dealer = z.infer<typeof dealerSchema>;
