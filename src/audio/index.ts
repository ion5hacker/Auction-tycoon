import soundsRaw from '../assets/sounds.json';
import { soundsSchema, type SoundId } from '../schemas/sounds';
import { onGameStep } from '../store/gameStore';
import { useSoundPrefs } from '../store/soundPrefs';
import { soundsFor } from './cues';
import { SoundEngine, type AudioLike } from './engine';
import { vibrate } from './haptics';

export const soundManifest = soundsSchema.parse(soundsRaw);

function createContext(): AudioLike | null {
  const Ctor = (window as { AudioContext?: new () => AudioLike; webkitAudioContext?: new () => AudioLike }).AudioContext
    ?? (window as { webkitAudioContext?: new () => AudioLike }).webkitAudioContext;
  return Ctor ? new Ctor() : null;
}

export const sound = new SoundEngine(soundManifest, () => useSoundPrefs.getState(), createContext);

/** Звук и вибрация одного момента игры. */
export function feedback(id: SoundId): void {
  sound.play(id);
  vibrate(id, useSoundPrefs.getState().vibration);
}

/** Подключение: первое касание открывает звук (правило iOS), шаги игры озвучиваются по событиям. Только из main.tsx. */
export function installSound(doc: Document): void {
  const unlock = () => sound.unlock();
  doc.addEventListener('pointerdown', unlock, { passive: true });
  doc.addEventListener('keydown', unlock);
  onGameStep((events, before, after, action) => {
    for (const id of soundsFor(events, before, after, action)) feedback(id);
  });
}
