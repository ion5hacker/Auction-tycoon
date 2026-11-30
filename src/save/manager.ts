import type { GameState } from '../core/state';
import { parseSave } from './codec';
import { DEFAULT_SLOT, type SaveBackend } from './types';

export interface SaveManagerOptions {
  slot?: string;
  throttleMs: number;
  now?: () => number;
}

/**
 * Автосейв: requestSave() после важного действия (не чаще throttleMs),
 * flush() — немедленно (visibilitychange/pagehide).
 */
export class SaveManager {
  private slot: string;
  private now: () => number;
  private pending: GameState | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastSaved = -Infinity;
  private chain: Promise<void> = Promise.resolve();

  constructor(
    private backend: SaveBackend,
    private opts: SaveManagerOptions,
  ) {
    this.slot = opts.slot ?? DEFAULT_SLOT;
    this.now = opts.now ?? Date.now;
  }

  /** null — сейва нет. Бросает, если сейв повреждён или новее игры (решает UI). */
  async load(): Promise<GameState | null> {
    const rec = await this.backend.load(this.slot);
    return rec ? parseSave(rec.data) : null;
  }

  requestSave(state: GameState): void {
    this.pending = state;
    if (this.timer) return;
    const wait = Math.max(0, this.lastSaved + this.opts.throttleMs - this.now());
    this.timer = setTimeout(() => void this.flush(), wait);
  }

  /** Записывает последнее запрошенное состояние сразу. */
  flush(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const state = this.pending;
    if (!state) return this.chain;
    this.pending = null;
    this.lastSaved = this.now();
    this.chain = this.chain.then(() =>
      this.backend.save({ slot: this.slot, version: state.version, data: state, updatedAt: this.lastSaved }),
    );
    return this.chain;
  }

  /** Сохранить без троттлинга. */
  saveNow(state: GameState): Promise<void> {
    this.pending = state;
    return this.flush();
  }

  async clear(): Promise<void> {
    this.pending = null;
    await this.backend.remove(this.slot);
  }
}
