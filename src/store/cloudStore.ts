import { create } from 'zustand';
import type { SaveSummary } from '../cloud/sync';

/** Состояние облака для UI (не часть сейва). */
export type CloudStatus = 'off' | 'syncing' | 'ok' | 'error' | 'newer';

export interface CloudConflict {
  local: SaveSummary | null;
  cloud: SaveSummary | null;
}

interface CloudUi {
  status: CloudStatus;
  /** Почта привязана к игроку (иначе облако анонимное и держится на этом устройстве). */
  email: string | null;
  conflict: CloudConflict | null;
  /** Последнее сообщение о привязке/входе: письмо отправлено или ошибка. */
  notice: 'sent' | 'error' | null;
  set(patch: Partial<Omit<CloudUi, 'set'>>): void;
}

export const useCloud = create<CloudUi>((set) => ({
  status: 'off',
  email: null,
  conflict: null,
  notice: null,
  set: (patch) => set(patch),
}));
