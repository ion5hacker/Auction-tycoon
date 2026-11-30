import { z } from 'zod';
import { i18nKeySchema, idSchema } from './common';

/** Условия «шаг выполнен» вычисляются по состоянию (см. core/tutorial): в данных только имя условия. */
export const TUTORIAL_DONE = ['bidStarted', 'lotWon', 'paid', 'shipped', 'arrived', 'sold'] as const;

/** Шаг обучения первой машины: что сказать, на какую вкладку указать, когда шаг считается выполненным. */
export const tutorialStepSchema = z.object({
  id: idSchema,
  textKey: i18nKeySchema,
  tab: z.enum(['office', 'auction', 'garage', 'shipping', 'dealers', 'orders']),
  done: z.enum(TUTORIAL_DONE),
});
export const tutorialSchema = z.array(tutorialStepSchema).min(1);
export type TutorialStep = z.infer<typeof tutorialStepSchema>;
