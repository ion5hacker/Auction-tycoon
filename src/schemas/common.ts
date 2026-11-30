import { z } from 'zod';

/** ID в данных стабильны навсегда: на них ссылаются сейвы. */
export const idSchema = z.string().regex(/^[a-z][a-z0-9_]*$/, 'id: snake_case, начинается с буквы');

/** Ключ локализации, например "staff.bidder.name". */
export const i18nKeySchema = z.string().regex(/^[a-z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/);

/** Эффект: { stat: "auctionFee", mod: -0.1 }. Считается только в core/effects.ts. */
export const effectSchema = z.object({
  stat: z.string().min(1),
  mod: z.number(),
});

/** Условие разблокировки: { requires: { rank: 3, staff: ["lawyer"] } }. */
export const requiresSchema = z.object({
  rank: z.number().int().min(1).optional(),
  money: z.number().int().min(0).optional(),
  staff: z.array(idSchema).optional(),
  officeLevel: z.number().int().min(1).optional(),
});

export type Effect = z.infer<typeof effectSchema>;
export type Requires = z.infer<typeof requiresSchema>;
