import { describe, expect, it, vi } from 'vitest';
import { createInitialState, STATE_VERSION, type GameState } from '../core/state';
import { balance } from '../data';
import { Backups } from './backups';
import { MemoryBackend } from './indexeddb';
import { SaveManager } from './manager';
import type { SaveBackend } from './types';

const DAY = balance.dayLengthMinutes * 60_000;
const onDay = (day: number, money = day): GameState => {
  const s = createInitialState('bk', 0);
  return { ...s, money, clock: { ...s.clock, gameMs: day * DAY + 5 } };
};

function setup(now = () => 1000) {
  const backend = new MemoryBackend();
  const backups = new Backups(backend, 'main', 3);
  const manager = new SaveManager(backend, { throttleMs: 0, now, backups });
  return { backend, backups, manager };
}
const days = async (b: Backups) => (await b.daily()).map((x) => x.day);

describe('дневные копии', () => {
  it('сменился игровой день — копия последнего состояния прошлого дня; в тот же день копий нет', async () => {
    const { backups, manager } = setup();
    await manager.saveNow(onDay(0, 10));
    await manager.saveNow(onDay(0, 11));
    expect(await backups.daily()).toEqual([]);
    await manager.saveNow(onDay(1, 20));
    const [snap] = await backups.daily();
    expect(snap).toMatchObject({ kind: 'daily', day: 0, version: STATE_VERSION, savedAt: 1000 });
    expect((snap!.data as GameState).money).toBe(11);
  });

  it('кольцо: новые впереди, старше лимита уходят', async () => {
    const { backups, manager } = setup();
    for (let d = 0; d <= 5; d++) await manager.saveNow(onDay(d));
    expect(await days(backups)).toEqual([4, 3, 2]);
  });

  it('после офлайн-догона в копию уходит состояние до ухода', async () => {
    const { backend, backups } = setup();
    await new SaveManager(backend, { throttleMs: 0 }).saveNow(onDay(3, 33)); // прошлая сессия
    const manager = new SaveManager(backend, { throttleMs: 0, backups });
    await manager.load();
    await manager.saveNow(onDay(39, 99)); // догон 12 ч
    const [snap] = await backups.daily();
    expect(snap).toMatchObject({ day: 3 });
    expect((snap!.data as GameState).money).toBe(33);
  });

  it('восстановили копию раньшего дня — новая копия не снимается', async () => {
    const { backups, manager } = setup();
    await manager.saveNow(onDay(4));
    await manager.saveNow(onDay(2)); // восстановление
    expect(await backups.daily()).toEqual([]);
    await manager.saveNow(onDay(3));
    expect(await days(backups)).toEqual([2]);
  });

  it('копия не записалась — сам сейв всё равно записан', async () => {
    const { backend, manager } = setup();
    const save = backend.save.bind(backend);
    vi.spyOn(backend, 'save').mockImplementation((r) => (r.slot === 'main.backups' ? Promise.reject(new Error('quota')) : save(r)));
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await manager.saveNow(onDay(0));
    await manager.saveNow(onDay(1, 77));
    expect(((await backend.load('main'))!.data as GameState).money).toBe(77);
    expect(err).toHaveBeenCalledWith('save backup failed', expect.any(Error));
    err.mockRestore();
  });

  it('нечитаемый контейнер копий — список пуст, новые копии пишутся заново', async () => {
    const { backend, backups } = setup();
    await backend.save({ slot: 'main.backups', version: 1, data: 'garbage', updatedAt: 1 });
    expect(await backups.daily()).toEqual([]);
    await backups.addDaily(onDay(7), 5);
    expect(await days(backups)).toEqual([7]);
  });
});

describe('копия до миграции', () => {
  const old = (backend: SaveBackend, data: unknown) => backend.save({ slot: 'main', version: 26, data, updatedAt: 1 });

  it('сейв старой версии: сырые данные сохраняются до миграции, игра загружается', async () => {
    const { backend, backups, manager } = setup(() => 4242);
    const raw = { ...JSON.parse(JSON.stringify(onDay(6, 66))), version: 26 };
    await old(backend, raw);
    const loaded = await manager.load();
    expect(loaded!.version).toBe(STATE_VERSION);
    expect(await backups.premigration()).toEqual({ kind: 'premigration', day: 6, version: 26, savedAt: 4242, data: raw });
    expect((await backups.list()).map((x) => x.kind)).toEqual(['premigration']);
  });

  it('даже если миграция падает — сырой сейв сохранён', async () => {
    const { backend, backups, manager } = setup();
    await old(backend, { version: 26, broken: true });
    await expect(manager.load()).rejects.toThrow();
    expect(await backups.premigration()).toMatchObject({ day: -1, data: { version: 26, broken: true } });
  });

  it('сейв текущей версии снимка до миграции не делает', async () => {
    const { backend, backups, manager } = setup();
    await backend.save({ slot: 'main', version: STATE_VERSION, data: onDay(1), updatedAt: 1 });
    await manager.load();
    expect(await backups.premigration()).toBeNull();
  });
});
