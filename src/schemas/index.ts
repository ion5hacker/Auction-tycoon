import type { ZodType } from 'zod';
import { balanceSchema } from './balance';

/** Реестр: имя файла в src/data → схема. Тест проверяет, что все файлы валидны. */
export const dataSchemas: Record<string, ZodType> = {
  'balance.json': balanceSchema,
};

export * from './common';
export * from './balance';
