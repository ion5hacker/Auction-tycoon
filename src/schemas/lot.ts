import { z } from 'zod';

export const defectSchema = z.object({ code: z.string(), zone: z.string() });

/** Снимок лота: хранится в торгах и покупках, поэтому входит в схему сейва. */
export const lotSchema = z.object({
  id: z.string(),
  hallId: z.string(),
  day: z.number().int(),
  number: z.number().int().min(1),
  modelId: z.string(),
  year: z.number().int(),
  mileageKm: z.number().min(0),
  grade: z.string(),
  interiorGrade: z.string(),
  defects: z.array(defectSchema),
  seconds: z.number().positive(),
  startPrice: z.number().int().min(0),
  reserve: z.number().int().nullable(),
  marketPrice: z.number().int(),
  hidden: z.object({ trueGrade: z.string(), hiddenDefects: z.array(defectSchema), fraud: z.enum(['rolled_back_odometer', 'rebuilt_body', 'flood']).nullable() }),
  remarks: z.array(z.string()),
});
