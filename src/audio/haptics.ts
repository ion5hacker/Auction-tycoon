import type { SoundId } from '../schemas/sounds';

/** Узоры вибрации (мс): только для ощутимых моментов торгов. */
export const VIBRATION: Partial<Record<SoundId, number | number[]>> = {
  bid: 12,
  outbid: [40, 40, 40],
  win: [30, 60, 30, 60, 80],
};

type Vibrator = { vibrate?: (pattern: number | number[]) => boolean };

/** Вибрация, если включена и поддерживается (на iOS `navigator.vibrate` нет — тихо ничего не делаем). */
export function vibrate(id: SoundId, enabled: boolean, nav: Vibrator | undefined = typeof navigator === 'undefined' ? undefined : (navigator as Vibrator)): boolean {
  const pattern = VIBRATION[id];
  if (!enabled || pattern === undefined || typeof nav?.vibrate !== 'function') return false;
  try {
    return nav.vibrate(pattern);
  } catch {
    return false;
  }
}
