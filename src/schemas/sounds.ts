import { z } from 'zod';

/** Звуки игры. Новый звук — id сюда и запись в assets/sounds.json. */
export const SOUND_IDS = ['hammer', 'bid', 'outbid', 'win', 'money', 'error'] as const;
export type SoundId = (typeof SOUND_IDS)[number];

/** Нота синтезированной заглушки: частота (Гц), начало и длительность (с), громкость 0–1; `to` — скольжение частоты к концу ноты. */
const noteSchema = z.object({
  freq: z.number().positive(),
  to: z.number().positive().optional(),
  at: z.number().min(0),
  dur: z.number().positive().max(2),
  gain: z.number().min(0).max(1),
});

/**
 * Звук: пока синтезируется из нот (без файлов); финальная запись подменит запись `file` (путь к аудио в public/),
 * как спрайты в sprites.json.
 */
const soundSchema = z.object({
  wave: z.enum(['sine', 'square', 'triangle', 'sawtooth']),
  notes: z.array(noteSchema).min(1),
  file: z.string().optional(),
});

export const soundsSchema = z.object(Object.fromEntries(SOUND_IDS.map((id) => [id, soundSchema])) as Record<SoundId, typeof soundSchema>);
export type SoundDef = z.infer<typeof soundSchema>;
export type SoundManifest = z.infer<typeof soundsSchema>;
