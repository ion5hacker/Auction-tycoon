import { dayOf } from '../core/clock';
import { STATE_VERSION } from '../core/state';
import { balance } from '../data';
import { parseSave } from '../save/codec';
import type { SaveBackend, SaveRecord } from '../save/types';

export type SyncPlan = 'noop' | 'push' | 'pull' | 'conflict';
export type SyncChoice = 'local' | 'cloud';

/**
 * Что делать с локальным и облачным сейвом. `syncedAt` — `updatedAt` записи, на которой они сходились в последний раз
 * (null — ещё не синхронизировались). Одинаковый `updatedAt` = одна и та же запись. Изменилась только одна сторона —
 * её и переносим; изменились обе (или связи не было, а записи разные) — решает игрок: молча затирать прогресс нельзя.
 */
export function planSync(local: SaveRecord | null, cloud: SaveRecord | null, syncedAt: number | null): SyncPlan {
  if (!local && !cloud) return 'noop';
  if (!cloud) return 'push';
  if (!local) return 'pull';
  if (local.updatedAt === cloud.updatedAt) return 'noop';
  if (syncedAt === null) return 'conflict';
  const localChanged = local.updatedAt > syncedAt;
  const cloudChanged = cloud.updatedAt > syncedAt;
  if (localChanged && cloudChanged) return 'conflict';
  return localChanged ? 'push' : cloudChanged ? 'pull' : 'noop';
}

/** Краткая сводка сейва для окна выбора («у тебя ¥…, уровень…, день…»). null — сейв не читается. */
export interface SaveSummary {
  money: number;
  level: number;
  rank: number;
  day: number;
  deals: number;
  updatedAt: number;
}
export function summarize(rec: SaveRecord): SaveSummary | null {
  try {
    const s = parseSave(rec.data);
    return { money: s.money, level: s.level, rank: s.rank, day: dayOf(s.clock.gameMs, balance.dayLengthMinutes * 60_000), deals: s.sales.stats.deals, updatedAt: rec.updatedAt };
  } catch {
    return null;
  }
}

export type SyncOutcome =
  | { kind: 'noop' }
  | { kind: 'pushed' }
  | { kind: 'pulled'; record: SaveRecord }
  /** Облачный сейв из более новой версии игры: не трогаем ни его, ни локальный. */
  | { kind: 'cloud_newer' }
  | { kind: 'conflict'; local: SaveRecord; cloud: SaveRecord };

const META_SLOT = 'sync-meta';

/** Синхронизация локального хранилища с облаком. Не знает ни про UI, ни про GameState: только записи. */
export class CloudSync {
  constructor(
    private readonly local: SaveBackend,
    private readonly cloud: SaveBackend,
    private readonly slot: string,
  ) {}

  private async syncedAt(): Promise<number | null> {
    const m = await this.local.load(META_SLOT);
    const v = (m?.data as { syncedAt?: unknown } | undefined)?.syncedAt;
    return typeof v === 'number' ? v : null;
  }
  private markSynced(at: number): Promise<void> {
    return this.local.save({ slot: META_SLOT, version: 1, data: { syncedAt: at }, updatedAt: at });
  }

  /** `allowPull: false` — для фоновых синков во время игры: чужую запись поверх идущей игры не подсовываем. */
  async sync(opts: { allowPull: boolean } = { allowPull: true }): Promise<SyncOutcome> {
    const [local, cloud, at] = await Promise.all([this.local.load(this.slot), this.cloud.load(this.slot), this.syncedAt()]);
    if (cloud && cloud.version > STATE_VERSION) return { kind: 'cloud_newer' };
    const plan = planSync(local, cloud, at);
    if (plan === 'push') return this.pushRecord(local!);
    if (plan === 'pull') return opts.allowPull ? this.pullRecord(cloud!) : { kind: 'noop' };
    if (plan === 'conflict') return { kind: 'conflict', local: local!, cloud: cloud! };
    if (local && cloud && at !== local.updatedAt) await this.markSynced(local.updatedAt); // записи совпали сами — запомнить
    return { kind: 'noop' };
  }

  /** Выбор игрока после конфликта: перенести локальный сейв в облако или облачный — на устройство. */
  async resolve(choice: SyncChoice, local: SaveRecord, cloud: SaveRecord): Promise<SyncOutcome> {
    // Пока игрок думал, автосейв мог продвинуть локальную запись: отправляем свежую, а не ту, что показывали.
    if (choice === 'local') return this.pushRecord((await this.local.load(this.slot)) ?? local);
    return this.pullRecord(cloud);
  }

  private async pushRecord(rec: SaveRecord): Promise<SyncOutcome> {
    await this.cloud.save(rec);
    await this.markSynced(rec.updatedAt);
    return { kind: 'pushed' };
  }
  private async pullRecord(rec: SaveRecord): Promise<SyncOutcome> {
    await this.local.save(rec); // updatedAt сохраняется: записи считаются одинаковыми
    await this.markSynced(rec.updatedAt);
    return { kind: 'pulled', record: rec };
  }
}
