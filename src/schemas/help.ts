import { z } from 'zod';
import { i18nKeySchema, idSchema } from './common';

/** Таблицы справки строятся из данных игры (не пишутся руками), поэтому не расходятся с ней. */
export const HELP_TABLES = ['defectCodes', 'defectCounts', 'grades', 'interior', 'halls', 'ranks', 'carriers', 'trust', 'currencies'] as const;
export type HelpTable = (typeof HELP_TABLES)[number];

/** Блок статьи: абзац (ключ текста) или таблица из данных. */
const blockSchema = z.union([z.object({ text: i18nKeySchema }), z.object({ table: z.enum(HELP_TABLES) })]);

/** Статья «Записок Гэна». */
export const helpArticleSchema = z.object({
  id: idSchema,
  titleKey: i18nKeySchema,
  blocks: z.array(blockSchema).min(1),
});
export const helpSchema = z.array(helpArticleSchema).min(1);
export type HelpArticle = z.infer<typeof helpArticleSchema>;
export type HelpBlock = z.infer<typeof blockSchema>;
