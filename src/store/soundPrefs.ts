import { create } from 'zustand';

const KEY = 'at.sound';

export interface SoundSettings {
  muted: boolean;
  /** Общая громкость и громкость эффектов, 0–1 (итог — произведение). */
  master: number;
  sfx: number;
  vibration: boolean;
}

export const DEFAULT_SOUND: SoundSettings = { muted: false, master: 0.8, sfx: 0.8, vibration: true };

const clamp01 = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);

function read(): SoundSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<SoundSettings> | null;
    if (!raw || typeof raw !== 'object') return DEFAULT_SOUND;
    return {
      muted: raw.muted === true,
      master: clamp01(raw.master, DEFAULT_SOUND.master),
      sfx: clamp01(raw.sfx, DEFAULT_SOUND.sfx),
      vibration: raw.vibration !== false,
    };
  } catch {
    return DEFAULT_SOUND;
  }
}

/** Звук и вибрация: настройки устройства (не часть сейва). */
interface SoundPrefs extends SoundSettings {
  update(patch: Partial<SoundSettings>): void;
}

export const useSoundPrefs = create<SoundPrefs>((set, get) => ({
  ...read(),
  update: (patch) => {
    set(patch);
    const { muted, master, sfx, vibration } = get();
    try {
      localStorage.setItem(KEY, JSON.stringify({ muted, master, sfx, vibration }));
    } catch {
      // storage unavailable: the choice lasts for this session
    }
  },
}));
