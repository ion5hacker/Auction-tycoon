import 'fake-indexeddb/auto';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { createInitialState } from '../core/state';
import { IndexedDbBackend, MemoryBackend } from './indexeddb';
import { SaveManager } from './manager';
import { migrate, SaveVersionError, type MigrationMap } from './migrations';
import { exportSave, importSave } from './codec';
import { gameStateSchema } from '../schemas/gameState';
import type { GameState } from '../core/state';
import type { z } from 'zod';

// Схема и тип обязаны совпадать: если разъедутся — не соберётся.
const _sync: GameState = {} as z.infer<typeof gameStateSchema>;
void _sync;

const fresh = () => createInitialState('seed-1', 1000);

afterEach(() => vi.useRealTimers());

describe('IndexedDbBackend', () => {
  it('сохраняет и читает запись, remove удаляет', async () => {
    const b = new IndexedDbBackend('t-db', 's');
    expect(await b.load('main')).toBeNull();
    await b.save({ slot: 'main', version: 1, data: fresh(), updatedAt: 5 });
    expect((await b.load('main'))?.data).toEqual(fresh());
    await b.remove('main');
    expect(await b.load('main')).toBeNull();
  });
});

describe('migrate', () => {
  const map: MigrationMap = {
    1: (d) => ({ ...d, gold: 0 }),
    2: (d) => ({ ...d, gems: (d.gold as number) + 1 }),
  };

  it('прогоняет цепочку v1 → v3 по порядку', () => {
    expect(migrate({ version: 1, a: 1 }, 3, map)).toEqual({ version: 3, a: 1, gold: 0, gems: 1 });
  });
  it('сейв текущей версии не трогает', () => {
    expect(migrate({ version: 3, x: 1 }, 3, map)).toEqual({ version: 3, x: 1 });
  });
  it('сейв новее игры — ошибка, а не молчаливая порча', () => {
    expect(() => migrate({ version: 9 }, 3, map)).toThrow(SaveVersionError);
  });
  it('нет шага миграции — ошибка', () => {
    expect(() => migrate({ version: 1 }, 3, { 1: (d) => d })).toThrow(/no migration from v2/);
  });
  it('мусор вместо сейва — ошибка', () => {
    expect(() => migrate(null)).toThrow(SaveVersionError);
    expect(() => migrate({ version: 'x' })).toThrow(SaveVersionError);
  });
  it('текущий сейв проходит с реальными миграциями проекта', () => {
    expect(migrate(fresh())).toEqual(fresh());
  });
});

describe('SaveManager', () => {
  it('save → load возвращает то же состояние', async () => {
    const m = new SaveManager(new MemoryBackend(), { throttleMs: 1000 });
    expect(await m.load()).toBeNull();
    await m.saveNow({ ...fresh(), money: 42 });
    expect((await m.load())?.money).toBe(42);
  });

  it('повреждённый сейв не загружается молча', async () => {
    const b = new MemoryBackend();
    await b.save({ slot: 'main', version: 1, data: { version: 1, money: 'много' }, updatedAt: 0 });
    await expect(new SaveManager(b, { throttleMs: 1 }).load()).rejects.toThrow();
  });

  it('троттлинг: серия requestSave пишет один раз, последним состоянием', async () => {
    vi.useFakeTimers();
    const b = new MemoryBackend();
    const spy = vi.spyOn(b, 'save');
    const m = new SaveManager(b, { throttleMs: 3000, now: () => Date.now() });
    m.requestSave({ ...fresh(), money: 1 });
    m.requestSave({ ...fresh(), money: 2 });
    m.requestSave({ ...fresh(), money: 3 });
    await vi.advanceTimersByTimeAsync(0);
    expect(spy).toHaveBeenCalledTimes(1);
    expect((spy.mock.calls[0]![0].data as GameState).money).toBe(3);
  });

  it('flush пишет немедленно (visibilitychange)', async () => {
    const b = new MemoryBackend();
    const m = new SaveManager(b, { throttleMs: 60_000 });
    await m.saveNow(fresh()); // lastSaved = сейчас
    m.requestSave({ ...fresh(), money: 7 });
    await m.flush();
    expect((await b.load('main'))?.data).toMatchObject({ money: 7 });
  });
});

describe('экспорт/импорт', () => {
  it('круговой обход сохраняет состояние', () => {
    const s = { ...fresh(), money: 123456789 };
    expect(importSave(exportSave(s))).toEqual(s);
  });
  it('мусор отвергается', () => {
    expect(() => importSave('hello')).toThrow();
    expect(() => importSave('AT1.@@@')).toThrow();
  });
});

describe('миграция v1 → v2', () => {
  it('добавляет торги и покупки, сохраняя остальное', () => {
    const { bidding: _b, purchases: _p, ...rest } = fresh();
    const v1 = { ...rest, version: 1, money: 777 };
    const migrated = migrate(v1);
    expect(migrated).toMatchObject({ version: 2, money: 777, bidding: { session: null, results: {} }, purchases: [] });
    expect(gameStateSchema.safeParse(migrated).success).toBe(true);
  });
  it('v1-сейв из хранилища загружается менеджером как v2', async () => {
    const { bidding: _b, purchases: _p, ...rest } = fresh();
    const b = new MemoryBackend();
    await b.save({ slot: 'main', version: 1, data: { ...rest, version: 1 }, updatedAt: 0 });
    const loaded = await new SaveManager(b, { throttleMs: 1 }).load();
    expect(loaded?.version).toBe(2);
    expect(loaded?.purchases).toEqual([]);
  });
});
