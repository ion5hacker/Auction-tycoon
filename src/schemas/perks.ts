import { z } from 'zod';
import { effectSchema, i18nKeySchema, idSchema, requiresSchema } from './common';

export const PERK_BRANCHES = ['trader', 'seller', 'logist'] as const;
export const perkBranchSchema = z.enum(PERK_BRANCHES);

/** Перк: покупается за очки (по одному очку за уровень), даёт эффекты через core/effects.ts. */
export const perkSchema = z.object({
  id: idSchema,
  branch: perkBranchSchema,
  nameKey: i18nKeySchema,
  descKey: i18nKeySchema,
  /** Цена в очках перков. */
  cost: z.number().int().positive(),
  /** Перки, которые нужно взять раньше (цепочка ветки). */
  after: z.array(idSchema),
  effects: z.array(effectSchema).min(1),
  requires: requiresSchema,
});
export const perksSchema = z.array(perkSchema).min(1);

export type Perk = z.infer<typeof perkSchema>;
export type PerkBranch = z.infer<typeof perkBranchSchema>;

export const perksStateSchema = z.object({ owned: z.array(idSchema) });
export type PerksState = z.infer<typeof perksStateSchema>;
