import { dayOf } from '../core/clock';
import type { GameState } from '../core/state';
import { balance } from '../data';
import { DEFAULT_SLOT, type SaveBackend, type SaveRecord } from './types';

/**
 * Резервная копия сейва на устройстве. `daily` — состояние на конец прошлого игрового дня (кольцо последних N),
 * `premigration` — сырой сейв старой версии до миграции (один, заменяется при следующем обновлении).
 */
export interface Snapshot {
  kind: 'daily' | 'premigration';
  /** Игровой день состояния (для `premigration` — если читается, иначе -1). */
  day: number;
  /** Версия формата `data` (у `premigration` — старая). */
  version: number;
  /** Когда снята копия, реальное время, мс. */
  savedAt: number;
  data: unknown;
}

/** Формат контейнера копий в хранилище. */
const FORMAT = 1;

const dayOfState = (s: GameState): number => dayOf(s.clock.gameMs, balance.dayLengthMinutes * 60_000);

function dayOfRaw(data: unknown): number {
  const ms = (data as { clock?: { gameMs?: unknown } } | null)?.clock?.gameMs;
  return typeof ms === 'number' ? dayOf(ms, balance.dayLengthMinutes * 60_000) : -1;
}

/**
 * Резервные копии лежат в том же хранилище, что и сейв, под своими ключами (`main.backups`, `main.premigration`):
 * облако синхронизирует только сам слот, копии остаются на устройстве.
 */
export class Backups {
  constructor(
    private readonly backend: SaveBackend,
    private readonly slot: string = DEFAULT_SLOT,
    private readonly limit: number = balance.saveBackups,
  ) {}

  private get ringKey(): string {
    return `${this.slot}.backups`;
  }

  private get preKey(): string {
    return `${this.slot}.premigration`;
  }

  /** Дневные копии, от новой к старой. Нечитаемый контейнер — копий нет (сам сейв это не задевает). */
  async daily(): Promise<Snapshot[]> {
    const rec = await this.backend.load(this.ringKey);
    const list = (rec?.data as { snapshots?: unknown } | undefined)?.snapshots;
    return Array.isArray(list) ? (list as Snapshot[]) : [];
  }

  async premigration(): Promise<Snapshot | null> {
    return ((await this.backend.load(this.preKey))?.data as Snapshot | undefined) ?? null;
  }

  /** Все копии для выбора: дневные от новой к старой, затем снимок до миграции. */
  async list(): Promise<Snapshot[]> {
    const [daily, pre] = await Promise.all([this.daily(), this.premigration()]);
    return pre ? [...daily, pre] : daily;
  }

  /** Добавляет дневную копию; старше `limit` — уходят. */
  async addDaily(state: GameState, savedAt: number): Promise<void> {
    const snap: Snapshot = { kind: 'daily', day: dayOfState(state), version: state.version, savedAt, data: state };
    const snapshots = [snap, ...(await this.daily())].slice(0, this.limit);
    await this.backend.save(this.record(this.ringKey, { snapshots }, savedAt));
  }

  /** Сырой сейв старой версии — до того, как его тронет миграция. */
  async savePremigration(rec: SaveRecord, savedAt: number): Promise<void> {
    const snap: Snapshot = { kind: 'premigration', day: dayOfRaw(rec.data), version: rec.version, savedAt, data: rec.data };
    await this.backend.save(this.record(this.preKey, snap, savedAt));
  }

  private record(slot: string, data: unknown, updatedAt: number): SaveRecord {
    return { slot, version: FORMAT, data, updatedAt };
  }
}

/** Наступил новый игровой день — пора снять копию прошлого состояния. */
export const isNewDay = (prev: GameState, next: GameState): boolean => dayOfState(next) > dayOfState(prev);

/** Копии текущей игры для UI (создаются в boot; null — хранилища нет). */
export let activeBackups: Backups | null = null;
export const setActiveBackups = (b: Backups | null): void => {
  activeBackups = b;
};
