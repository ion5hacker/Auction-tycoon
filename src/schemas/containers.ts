import { z } from 'zod';

/** Контейнер в сборке (v45): страна, порт выхода, перевозчик, машины на складе в порту и когда его открыли. */
export const containerSchema = z.object({
  id: z.string(),
  countryId: z.string(),
  portId: z.string(),
  carrierId: z.string(),
  carIds: z.array(z.string()),
  openedAtMs: z.number(),
});
export type Container = z.infer<typeof containerSchema>;

export const containersStateSchema = z.object({ open: z.array(containerSchema), nextId: z.number().int().min(1) });
export type ContainersState = z.infer<typeof containersStateSchema>;
