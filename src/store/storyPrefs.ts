import { create } from 'zustand';

const KEY = 'at.story.enabled';

function read(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

/** Сюжетные сцены вкл/выкл: настройка устройства (не часть сейва). Выключено — диалог не показывается, очередь ждёт. */
interface StoryPrefs {
  enabled: boolean;
  setEnabled(on: boolean): void;
}

export const useStoryPrefs = create<StoryPrefs>((set) => ({
  enabled: read(),
  setEnabled: (enabled) => {
    try {
      localStorage.setItem(KEY, enabled ? 'on' : 'off');
    } catch {
      // storage unavailable (private mode): the choice lasts for this session
    }
    set({ enabled });
  },
}));
