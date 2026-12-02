import type { Anim } from '../schemas/scene';

/** Номер кадра в момент `ms` от начала: по кругу или до последнего кадра. */
export function frameIndex(anim: Anim, ms: number): number {
  const step = Math.floor(Math.max(0, ms) / anim.frameMs);
  return anim.loop ? step % anim.frames.length : Math.min(anim.frames.length - 1, step);
}

/** Кадр анимации в момент `ms`: спрайт и сдвиг. */
export function frameAt(anim: Anim, ms: number): { id: string; dx: number; dy: number } {
  const i = frameIndex(anim, ms);
  const [dx, dy] = anim.offsets?.[i] ?? [0, 0];
  return { id: anim.frames[i]!, dx, dy };
}

/** Через сколько мс сменится кадр: шаг таймера, которого хватает анимациям (наименьший `frameMs`). */
export const tickMs = (list: readonly Anim[]): number => Math.min(...list.map((a) => a.frameMs));
