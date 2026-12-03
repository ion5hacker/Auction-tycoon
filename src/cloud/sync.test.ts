import { describe, it, expect } from 'vitest';
import { STATE_VERSION, createInitialState } from '../core/state';
import { MemoryBackend } from '../save/indexeddb';
import type { SaveRecord } from '../save/types';
import { CloudSync, planSync, summarize } from './sync';

const rec = (updatedAt: number, money = 1, version = STATE_VERSION): SaveRecord => ({
  slot: 'main', version, updatedAt, data: { ...createInitialState('s', 0), money },
});

describe('planSync', () => {
  it.each([
    ['ничего нигде', null, null, null, 'noop'],
    ['только локально', rec(5), null, null, 'push'],
    ['только в облаке', null, rec(5), null, 'pull'],
    ['одна и та же запись', rec(5), rec(5), null, 'noop'],
    ['разные, связи не было — решает игрок', rec(5), rec(9), null, 'conflict'],
    ['после синка изменился только локальный', rec(20), rec(10), 10, 'push'],
    ['после синка изменилось только облако', rec(10), rec(30), 10, 'pull'],
    ['изменились оба', rec(20), rec(30), 10, 'conflict'],
    ['после синка ничего не менялось (облако новее метки не стало)', rec(10), rec(10), 10, 'noop'],
  ] as const)('%s → %s', (_n, local, cloud, at, plan) => {
    expect(planSync(local, cloud, at)).toBe(plan);
  });
});

describe('CloudSync', () => {
  const setup = () => {
    const local = new MemoryBackend();
    const cloud = new MemoryBackend();
    return { local, cloud, sync: new CloudSync(local, cloud, 'main') };
  };

  it('первый запуск: локальный сейв уходит в облако; повторный синк ничего не делает', async () => {
    const { local, cloud, sync } = setup();
    await local.save(rec(100, 7));
    expect(await sync.sync()).toEqual({ kind: 'pushed' });
    expect((await cloud.load('main'))!.updatedAt).toBe(100);
    expect(await sync.sync()).toEqual({ kind: 'noop' });
  });
  it('новое устройство: облачный сейв приходит, запись и метка сохраняются', async () => {
    const { local, cloud, sync } = setup();
    await cloud.save(rec(200, 9));
    const out = await sync.sync();
    expect(out.kind).toBe('pulled');
    expect((await local.load('main'))!.updatedAt).toBe(200);
    expect(await sync.sync()).toEqual({ kind: 'noop' });
  });
  it('играл только этот телефон: следующий синк отправляет; играл другой — приходит при запуске, но не в фоне', async () => {
    const { local, cloud, sync } = setup();
    await local.save(rec(100));
    await sync.sync();
    await local.save(rec(150, 5));
    expect(await sync.sync({ allowPull: false })).toEqual({ kind: 'pushed' });
    await cloud.save(rec(400, 50)); // другое устройство
    expect(await sync.sync({ allowPull: false })).toEqual({ kind: 'noop' });
    expect((await local.load('main'))!.updatedAt).toBe(150); // игру не трогали
    expect((await sync.sync()).kind).toBe('pulled');
    expect((await local.load('main'))!.updatedAt).toBe(400);
  });
  it('конфликт: ничего не затирается, пока игрок не выбрал; выбор «этот» шлёт свежий локальный сейв', async () => {
    const { local, cloud, sync } = setup();
    await local.save(rec(100, 1));
    await cloud.save(rec(120, 2));
    const out = await sync.sync();
    expect(out.kind).toBe('conflict');
    if (out.kind !== 'conflict') return;
    expect((await local.load('main'))!.updatedAt).toBe(100);
    expect((await cloud.load('main'))!.updatedAt).toBe(120);
    await local.save(rec(130, 3)); // автосейв, пока игрок думал
    await sync.resolve('local', out.local, out.cloud);
    expect((await cloud.load('main'))!.updatedAt).toBe(130);
    expect(await sync.sync()).toEqual({ kind: 'noop' });
  });
  it('конфликт: выбор «облачный» заменяет локальный', async () => {
    const { local, cloud, sync } = setup();
    await local.save(rec(100, 1));
    await cloud.save(rec(120, 2));
    const out = await sync.sync();
    if (out.kind !== 'conflict') throw new Error('нет конфликта');
    const r = await sync.resolve('cloud', out.local, out.cloud);
    expect(r.kind).toBe('pulled');
    expect((await local.load('main'))!.updatedAt).toBe(120);
  });
  it('облако из более новой версии игры не трогаем и не перезаписываем', async () => {
    const { local, cloud, sync } = setup();
    await local.save(rec(100));
    await cloud.save(rec(50, 1, STATE_VERSION + 1));
    expect(await sync.sync()).toEqual({ kind: 'cloud_newer' });
    expect((await cloud.load('main'))!.version).toBe(STATE_VERSION + 1);
  });
});

describe('CloudSync: облачная запись, которую эта версия не читает', () => {
  const readable = (d: unknown) => typeof (d as { money?: unknown } | null)?.money === 'number';
  const broken = (updatedAt: number): SaveRecord => ({ slot: 'main', version: STATE_VERSION, updatedAt, data: { money: 'oops' } });
  const setup = () => {
    const local = new MemoryBackend();
    const cloud = new MemoryBackend();
    return { local, cloud, sync: new CloudSync(local, cloud, 'main', readable) };
  };

  it('при запуске не затирает локальный сейв и не трогает облачный', async () => {
    const { local, cloud, sync } = setup();
    await local.save(rec(100, 7));
    await sync.sync();
    await cloud.save(broken(300)); // другое устройство записало то, что эта версия не читает
    expect(await sync.sync()).toEqual({ kind: 'cloud_newer' });
    expect((await local.load('main'))!.data).toMatchObject({ money: 7 });
    expect((await cloud.load('main'))!.updatedAt).toBe(300);
  });
  it('новое устройство без своего сейва: облачный не тянется', async () => {
    const { local, cloud, sync } = setup();
    await cloud.save(broken(300));
    expect(await sync.sync()).toEqual({ kind: 'cloud_newer' });
    expect(await local.load('main')).toBeNull();
  });
  it('выбор «облачный» в конфликте не заменяет локальный нечитаемым', async () => {
    const { local, cloud, sync } = setup();
    await local.save(rec(100, 1));
    await cloud.save(broken(120));
    expect(await sync.resolve('cloud', rec(100, 1), broken(120))).toEqual({ kind: 'cloud_newer' });
    expect((await local.load('main'))!.data).toMatchObject({ money: 1 });
  });
});

describe('summarize', () => {
  it('сводка читаемого сейва и null для битого', () => {
    expect(summarize(rec(1, 777))).toMatchObject({ money: 777, level: 1, rank: 1, day: 0, deals: 0, updatedAt: 1 });
    expect(summarize({ ...rec(1), data: { nope: true } })).toBeNull();
  });
});
