import { create } from 'zustand';
import { readPref, writePref } from '../prefs';

const KEY = 'at.story.enabled';

/** Сюжетные сцены вкл/выкл: настройка устройства (не часть сейва). Выключено — диалог не показывается, очередь ждёт. */
interface StoryPrefs {
  enabled: boolean;
  setEnabled(on: boolean): void;
}

export const useStoryPrefs = create<StoryPrefs>((set) => ({
  enabled: readPref(KEY) !== 'off',
  setEnabled: (enabled) => {
    writePref(KEY, enabled ? 'on' : 'off');
    set({ enabled });
  },
}));
