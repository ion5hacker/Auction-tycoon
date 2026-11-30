import { z } from 'zod';
import { i18nKeySchema, idSchema, requiresSchema } from './common';

/** Порт выхода. Позиция — километры от начала карты (для расстояния до залов и для карты). */
export const portSchema = z.object({
  id: idSchema,
  nameKey: i18nKeySchema,
  pos: z.object({ x: z.number(), y: z.number() }),
  /** Портовый сбор за машину, йены. */
  portFee: z.number().int().min(0),
});
export const portsSchema = z.array(portSchema).min(1);

/** Транспортная компания: цена и скорость относительно базовых для страны, обслуживаемые порты. */
export const carrierSchema = z.object({
  id: idSchema,
  nameKey: i18nKeySchema,
  descKey: i18nKeySchema,
  /** Множитель фрахта страны. */
  freightMult: z.number().positive(),
  /** Множитель времени в пути. */
  timeMult: z.number().positive(),
  ports: z.array(idSchema).min(1),
  /** Рейсы идут по слотам игровых часов: каждые N минут (0, N, 2N…). Машина ждёт ближайший. */
  departEveryMinutes: z.number().positive(),
  /** Шанс повредить машину при перевозке (0–1), до эффектов `damageRisk`. */
  damageRisk: z.number().min(0).max(1),
  /**
   * Своё судно игрока: покупается один раз, содержание платится каждый день, везёт не больше `capacity` машин
   * одновременно и отходит сразу, без ожидания рейса (`departEveryMinutes` игнорируется). Без записи — обычный перевозчик.
   */
  own: z
    .object({
      buyCost: z.number().int().positive(),
      upkeepPerDay: z.number().int().min(0),
      capacity: z.number().int().positive(),
      requires: requiresSchema,
    })
    .optional(),
});
export const carriersSchema = z.array(carrierSchema).min(1);

export type Port = z.infer<typeof portSchema>;
export type Carrier = z.infer<typeof carrierSchema>;
