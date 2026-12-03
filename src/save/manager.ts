import { STATE_VERSION, type GameState } from '../core/state';
import { isNewDay, type Backups } from './backups';
import { parseSave, saveProblem } from './codec';
import { DEFAULT_SLOT, type SaveBackend, type SaveRecord } from './types';

export interface SaveManagerOptions {
  slot?: string;
  throttleMs: number;
  now?: () => number;
  /** Резервные копии: дневное кольцо и снимок до миграции. Без них — только сам сейв. */
  backups?: Backups;
  /** Запись не удалась (квота, ошибка хранилища): сказать игроку. Состояние остаётся в очереди до следующей записи. */
  onError?: (err: unknown) => void;
  /**
   * Состояние не проходит схему — при следующем запуске сейв не откроется. Запись всё равно идёт (прогресс не теряется),
   * а проблема («путь: сообщение») сообщается сразу, по разу на каждую новую.
   */
  onInvalid?: (problem: string) => void;
}

/** Версия формата внутри записи (её читает миграция); у старых записей могла не совпадать с полем записи. */
const versionOf = (rec: SaveRecord): number => {
  const v = (rec.data as { version?: unknown } | null)?.version;
  return typeof v === 'number' ? v : rec.version;
};

/**
 * Автосейв: requestSave() после важного действия (не чаще throttleMs),
 * flush() — немедленно (visibilitychange/pagehide). Сменился игровой день — перед записью
 * последнее состояние прошлого дня уходит в резервные копии.
 */
export class SaveManager {
  private slot: string;
  private now: () => number;
  private pending: GameState | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastSaved = -Infinity;
  private chain: Promise<void> = Promise.resolve();
  /** Последнее загруженное или записанное состояние: из него снимается дневная копия. */
  private last: GameState | null = null;
  /** О каких проблемах схемы уже сообщено: одна и та же не повторяется на каждой записи. */
  private reported = new Set<string>();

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
    if (!rec) return null;
    if (versionOf(rec) < STATE_VERSION) await this.guard(this.opts.backups?.savePremigration(rec, this.now()));
    this.last = parseSave(rec.data);
    return this.last;
  }

  requestSave(state: GameState): void {
    this.pending = state;
    if (this.timer) return;
    const wait = Math.max(0, this.lastSaved + this.opts.throttleMs - this.now());
    this.timer = setTimeout(() => void this.flush().catch(() => undefined), wait); // ошибку уже показал onError
  }

  /**
   * Записывает последнее запрошенное состояние сразу. Отклоняется, если запись не удалась; очередь записей при этом
   * не ломается (следующая запись идёт), а неудавшееся состояние ждёт следующего `flush`, если новее не пришло.
   */
  flush(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const state = this.pending;
    if (!state) return this.chain;
    this.pending = null;
    const savedAt = (this.lastSaved = this.now());
    const prev = this.last;
    this.last = state;
    const backup = prev && isNewDay(prev, state) ? this.opts.backups : undefined;
    this.check(state);
    const write = async () => {
      await this.guard(backup?.addDaily(prev!, savedAt));
      await this.backend.save({ slot: this.slot, version: state.version, data: state, updatedAt: savedAt });
    };
    // Предыдущая запись упала — эта всё равно пишет: цепочка из отклонённого промиса больше не исполнила бы ни одной.
    const run = this.chain.then(write, write).catch((err: unknown) => {
      this.pending ??= state;
      console.error('save failed', err);
      this.opts.onError?.(err);
      throw err;
    });
    this.chain = run.catch(() => undefined);
    return run;
  }

  /** Проверка схемой до записи (≈ 1 мс на сейв середины игры). */
  private check(state: GameState): void {
    const problem = saveProblem(state);
    if (problem === null || this.reported.has(problem)) return;
    this.reported.add(problem);
    console.error('save does not match schema', problem);
    this.opts.onInvalid?.(problem);
  }

  /** Копия не записалась — сам сейв всё равно пишем: резерв не должен мешать основному. */
  private async guard(work: Promise<void> | undefined): Promise<void> {
    try {
      await work;
    } catch (err) {
      console.error('save backup failed', err);
    }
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
