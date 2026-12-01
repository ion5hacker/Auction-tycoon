import { z } from 'zod';
import { i18nKeySchema, idSchema } from './common';

/**
 * Замечание инспектора из аукционного листа. Без переводчика игрок видит `jargonKey` — вымышленный «аукционный жаргон»
 * (корни из словаря `JARGON_ROOTS`, не читается ни на каком реальном языке), с переводчиком — `textKey`.
 * `jaKey` (японский текст) — старое поле, оставлено для совместимости и в интерфейсе не показывается. `when` — при каком скрытом состоянии лота оно может выпасть:
 * `hidden_bad` — машина хуже оценки (подсказка; у чистой машины бывает ложной тревогой),
 * `hidden_good` — лучше оценки, `any` — нейтральный шум.
 */
export const remarkSchema = z.object({
  id: idSchema,
  textKey: i18nKeySchema,
  jaKey: i18nKeySchema,
  jargonKey: i18nKeySchema,
  when: z.enum(['any', 'hidden_bad', 'hidden_good']),
  signal: z.enum(['neutral', 'warning', 'good']),
  weight: z.number().positive(),
});
/**
 * Словарь жаргона: корень → смысл (для сценария и проверки; игроку смысл не показывается).
 * Замечания складываются из этих корней, чтобы внимательный игрок со временем начал их узнавать.
 */
export const JARGON_ROOTS: Record<string, string> = {
  VEKTO: 'ремонт', ZORRE: 'подозрение', DRAHN: 'рама', KUL: 'низ, днище', MIRSA: 'ржавчина', OLVA: 'масло', TEP: 'течь',
  NURO: 'пробег', KESH: 'неизвестно', SANVI: 'обслуживание', BELA: 'книжка', OZU: 'один', HANTA: 'владелец',
  TIRRO: 'прибор', DROU: 'второй, не родной', KA: 'есть, стоит', TA: 'есть следы', NAX: 'нет', PYRRA: 'курение',
  SELK: 'сиденье', GRUN: 'износ', RODDA: 'шины', ISHKA: 'хорошие', KAAB: 'ключ',
};

export const remarksSchema = z.array(remarkSchema).min(1);

export type Remark = z.infer<typeof remarkSchema>;
