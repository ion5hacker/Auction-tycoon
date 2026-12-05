import { DEFAULT_SLOT } from '../save/types';

/**
 * Пределы облачного сейва. Те же проверки стоят в базе (`supabase/migrations/20261205000000_saves_hardening.sql`,
 * тест сверяет числа): анонимный вход открыт всем, и без пределов любой мог бы складывать в таблицу что угодно.
 * Клиент проверяет сам, чтобы отказ был понятной ошибкой до сети, а не нарушением ограничения в ответе базы.
 */
export const CLOUD_SLOTS: readonly string[] = [DEFAULT_SLOT];
/** 1 MB. Сейв поздней партии ≈ 90 KB и с днями не растёт (src/sim/saveSize.test.ts) — запас больше чем десятикратный. */
export const CLOUD_SAVE_MAX_BYTES = 1_048_576;

/** Размер данных в байтах UTF-8 (в базе — `octet_length(data::text)`, там чуть больше из-за пробелов jsonb). */
export const cloudSaveBytes = (data: unknown): number => new TextEncoder().encode(JSON.stringify(data)).length;
