import 'fake-indexeddb/auto';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { createInitialState } from '../core/state';
import { IndexedDbBackend, MemoryBackend } from './indexeddb';
import { SaveManager } from './manager';
import { migrate, SaveVersionError, type MigrationMap } from './migrations';
import { exportSave, importSave, saveProblem } from './codec';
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

  /** Хранилище, которое падает на первых `fails` записях (квота, временная ошибка IndexedDB). */
  const flaky = (fails: number) => {
    const b = new MemoryBackend();
    const save = b.save.bind(b);
    b.save = async (r) => {
      if (fails-- > 0) throw new Error('QuotaExceededError');
      return save(r);
    };
    return b;
  };

  it('после неудачной записи автосейв не умирает: следующая запись доходит', async () => {
    const b = flaky(1);
    const m = new SaveManager(b, { throttleMs: 1 });
    await expect(m.saveNow({ ...fresh(), money: 1 })).rejects.toThrow('Quota');
    await m.saveNow({ ...fresh(), money: 2 });
    expect((await b.load('main'))?.data).toMatchObject({ money: 2 });
  });

  it('неудачная запись сообщается и остаётся в очереди: следующий flush её дописывает', async () => {
    const b = flaky(1);
    const errors: unknown[] = [];
    const m = new SaveManager(b, { throttleMs: 60_000, onError: (e) => errors.push(e) });
    m.requestSave({ ...fresh(), money: 5 });
    await expect(m.flush()).rejects.toThrow();
    expect(errors).toHaveLength(1);
    await m.flush(); // например, игрок ушёл в фон: новых изменений не было
    expect((await b.load('main'))?.data).toMatchObject({ money: 5 });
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

describe('SaveManager: состояние проверяется схемой до записи', () => {
  // Сломанное состояние (как заказ по лоту с price: 0 до аудита) раньше обнаруживалось только при следующем запуске,
  // когда сейв уже не открывался. Теперь — в момент записи.
  const broken = (field: 'money' | 'rank'): GameState => ({ ...fresh(), [field]: Number.NaN });
  const quiet = () => vi.spyOn(console, 'error').mockImplementation(() => undefined);

  it('saveProblem: целое состояние — null, сломанное — путь до поля и что не так', () => {
    expect(saveProblem(fresh())).toBeNull();
    expect(saveProblem(broken('money'))).toMatch(/^money: ./);
  });

  it('сломанное состояние всё равно пишется (прогресс не теряется), а проблема сообщается сразу', async () => {
    quiet();
    const b = new MemoryBackend();
    const problems: string[] = [];
    const m = new SaveManager(b, { throttleMs: 0, onInvalid: (p) => problems.push(p) });
    await m.saveNow(broken('money'));
    expect(problems).toEqual([expect.stringMatching(/^money: /)]);
    expect((await b.load('main'))?.data).toMatchObject({ money: Number.NaN });
  });

  it('одна и та же проблема — одно сообщение, а не тост на каждую запись; новая — снова', async () => {
    quiet();
    const problems: string[] = [];
    const m = new SaveManager(new MemoryBackend(), { throttleMs: 0, onInvalid: (p) => problems.push(p) });
    for (let i = 0; i < 3; i++) await m.saveNow(broken('money'));
    await m.saveNow(fresh());
    await m.saveNow(broken('rank'));
    expect(problems).toEqual([expect.stringMatching(/^money: /), expect.stringMatching(/^rank: /)]);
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
