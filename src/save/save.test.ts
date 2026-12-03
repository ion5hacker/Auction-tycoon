import 'fake-indexeddb/auto';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { createInitialState, STATE_VERSION } from '../core/state';
import { auctions } from '../data';
import { generateLots } from '../core/lots/generate';
import { act } from '../core/testing/bidKit';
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
    const migrated = migrate(v1, 2);
    expect(migrated).toMatchObject({ version: 2, money: 777, bidding: { session: null, results: {} }, purchases: [] });
  });
  it('v1-сейв из хранилища проходит всю цепочку до текущей версии', async () => {
    const { bidding: _b, purchases: _p, ...rest } = fresh();
    const b = new MemoryBackend();
    await b.save({ slot: 'main', version: 1, data: { ...rest, version: 1 }, updatedAt: 0 });
    const loaded = await new SaveManager(b, { throttleMs: 1 }).load();
    expect(loaded?.version).toBe(STATE_VERSION);
    expect(loaded?.purchases).toEqual([]);
  });
});

describe('миграция v2 → v3', () => {
  it('сейв без торгов: просто поднимает версию', () => {
    const v2 = { ...fresh(), version: 2, bidding: { session: null, results: {} } }; // формат v2
    expect(migrate(v2, 3)).toMatchObject({ version: 3, bidding: { session: null, results: {} } });
  });
  it('идущая сессия получает выключенную автоставку, схема принимает результат', () => {
    const lot = generateLots(auctions[0]!, 0, 'mig')[0]!;
    const s = act(fresh(), { type: 'bid.start', lot, hall: auctions[0]! }).state;
    const { autoBid: _a, by: _b, dropped: _d, ...oldSession } = s.bidding.sessions[0]!;
    const v2 = { ...s, version: 2, bidding: { session: oldSession, results: {} } }; // формат v2: одна сессия
    const migrated = migrate(v2) as unknown as GameState;
    expect(migrated.version).toBe(STATE_VERSION);
    expect(migrated.bidding.sessions[0]!.autoBid).toBeNull();
    expect(gameStateSchema.safeParse(migrated).success).toBe(true);
    expect(migrated.bidding.sessions[0]!.lot.id).toBe(lot.id);
  });
});

describe('миграция v3 → v4', () => {
  it('добавляет пустой склад, остальное не трогает', () => {
    const { garage: _g, ...rest } = fresh();
    const migrated = migrate({ ...rest, version: 3, money: 123 });
    expect(migrated).toMatchObject({ version: STATE_VERSION, money: 123, garage: [] });
    expect(gameStateSchema.safeParse(migrated).success).toBe(true);
  });
  it('сейв v3 с покупкой и результатом торгов переживает всю цепочку', () => {
    const { garage: _g, ...rest } = fresh();
    const lot = generateLots(auctions[0]!, 0, 'mig4')[0]!;
    const purchases = [{ lot, price: 1, cost: 2, paid: false, wonAtMs: 0 }];
    const m = migrate({ ...rest, version: 3, purchases }) as unknown as GameState;
    expect(m.purchases).toEqual([{ lot, price: 1, cost: 2, wonAtMs: 0 }]); // флаг `paid` снят миграцией v26 → v27
    expect(m.garage).toEqual([]);
  });
});

describe('миграция v4 → v5', () => {
  it('добавляет пустые продажи и книгу учёта, остальное не трогает', () => {
    const { sales: _s, ledger: _l, ...rest } = fresh();
    const migrated = migrate({ ...rest, version: 4, money: 321 });
    expect(migrated).toMatchObject({
      version: STATE_VERSION,
      money: 321,
      sales: { offers: {}, journal: [], stats: { deals: 0, profit: 0 } },
      ledger: [],
    });
    expect(gameStateSchema.safeParse(migrated).success).toBe(true);
  });
});

describe('миграция v5 → v6', () => {
  it('добавляет пустой штат, остальное не трогает', () => {
    const { staff: _s, ...rest } = fresh();
    const migrated = migrate({ ...rest, version: 5, money: 555 });
    expect(migrated).toMatchObject({ version: STATE_VERSION, money: 555, staff: { hired: [], hiredTotal: 0, paidThroughDay: -1, load: { day: -1, lots: 0, overdue: 0 } } });
    expect(gameStateSchema.safeParse(migrated).success).toBe(true);
  });
});

describe('миграция v6 → v7', () => {
  it('добавляет пустую очередь биддера, остальное не трогает', () => {
    const { bidder: _b, ...rest } = fresh();
    const migrated = migrate({ ...rest, version: 6, money: 77 });
    expect(migrated).toMatchObject({ version: STATE_VERSION, money: 77, bidder: { orders: [] } });
    expect(gameStateSchema.safeParse(migrated).success).toBe(true);
  });
});

describe('миграция v7 → v8', () => {
  it('во всех вложенных снимках лотов появляется пустой список замечаний', () => {
    const lot = generateLots(auctions[0]!, 0, 'mig8')[0]!;
    const costs = { flat: 1, rate: 0, recycle: 0, commission: 0 };
    const base = act(fresh(), { type: 'bid.start', lot, hall: auctions[0]! }).state;
    const car = { id: lot.id, lot, price: 1, cost: 1, boughtAtMs: 0, damage: 0, status: 'in_garage' as const, shipment: null };
    const { by: _b, dropped: _d, ...oldSession } = base.bidding.sessions[0]!;
    const s = {
      ...base,
      // формат до v28: одна сессия, у итогов нет `by`
      bidding: {
        session: oldSession,
        results: { x: { status: 'unsold', price: 0, leader: null, endedAtMs: 1, negotiation: { lot, bidStep: 1000, costs, roundsLeft: 3, counter: null, expiresAtMs: 5, rng: 1 } } },
      },
      purchases: [{ lot, price: 1, cost: 1, wonAtMs: 0 }],
      garage: [car],
      bidder: { orders: [{ lot, limit: 100_000, placedAtMs: 0 }] },
    };
    const v7 = JSON.parse(JSON.stringify({ ...s, version: 7 }, (k, v) => (k === 'remarks' ? undefined : v)));
    expect(JSON.stringify(v7)).not.toContain('"remarks"');
    const migrated = migrate(v7) as unknown as GameState;
    expect(migrated.version).toBe(STATE_VERSION);
    expect(migrated.bidding.sessions[0]!.lot.remarks).toEqual([]);
    expect(migrated.bidding.results.x!.negotiation!.lot.remarks).toEqual([]);
    expect(migrated.purchases[0]!.lot.remarks).toEqual([]);
    expect(migrated.garage[0]!.lot.remarks).toEqual([]);
    expect(migrated.bidder.orders[0]!.lot.remarks).toEqual([]);
    expect(gameStateSchema.safeParse(migrated).success).toBe(true);
    expect(migrated.money).toBe(s.money);
  });
});

describe('миграция v8 → v9', () => {
  it('добавляет офис первого уровня без мебели, остальное не трогает', () => {
    const { office: _o, ...rest } = fresh();
    const migrated = migrate({ ...rest, version: 8, money: 99 });
    expect(migrated).toMatchObject({ version: STATE_VERSION, money: 99, office: { level: 1, furniture: [], paidThroughDay: -1 } });
    expect(gameStateSchema.safeParse(migrated).success).toBe(true);
  });
});

describe('миграция v9 → v10', () => {
  it('добавляет пустые перки, опыт и уровень не трогает', () => {
    const { perks: _p, ...rest } = fresh();
    const migrated = migrate({ ...rest, version: 9, xp: 120, level: 2 });
    expect(migrated).toMatchObject({ version: STATE_VERSION, xp: 120, level: 2, perks: { owned: [] } });
    expect(gameStateSchema.safeParse(migrated).success).toBe(true);
  });
});

describe('миграция v10 → v11', () => {
  it('добавляет пустые кредиты, остальное не трогает', () => {
    const { loans: _l, ...rest } = fresh();
    const migrated = migrate({ ...rest, version: 10, money: 31 });
    expect(migrated).toMatchObject({ version: STATE_VERSION, money: 31, loans: { items: [], taken: 0, paidThroughDay: -1 } });
    expect(gameStateSchema.safeParse(migrated).success).toBe(true);
  });
});

describe('миграция v11 → v12', () => {
  it('рейсам в пути добавляются порт и перевозчик, остальное не трогается', () => {
    const lot = generateLots(auctions[0]!, 0, 'mig12')[0]!;
    const shipment = { countryId: 'russia', departedAtMs: 0, arrivesAtMs: 5, fee: 100 };
    const stock = { id: 'a', lot, price: 1, cost: 1, boughtAtMs: 0, damage: 0, status: 'in_garage', shipment: null };
    const sea = { ...stock, id: 'b', status: 'shipping', shipment };
    const v11 = { ...fresh(), version: 11, money: 12, garage: [stock, sea] };
    const migrated = migrate(v11) as unknown as GameState;
    expect(migrated.version).toBe(STATE_VERSION);
    expect(migrated.garage[0]!.shipment).toBeNull();
    expect(migrated.garage[1]!.shipment).toEqual({ ...shipment, portId: 'toyama', carrierId: 'tokai_line', insured: false }); // insured: v32
    expect(migrated.money).toBe(12);
    expect(gameStateSchema.safeParse(migrated).success).toBe(true);
  });
});

describe('миграция v12 → v13', () => {
  it('у всех машин на складе появляется damage 0, остальное не трогается', () => {
    const lot = generateLots(auctions[0]!, 0, 'mig13')[0]!;
    const car = { id: 'a', lot, price: 1, cost: 1, boughtAtMs: 0, status: 'in_garage', shipment: null };
    const v12 = { ...fresh(), version: 12, money: 8, garage: [car, { ...car, id: 'b' }] };
    const migrated = migrate(v12) as unknown as GameState;
    expect(migrated.version).toBe(STATE_VERSION);
    expect(migrated.garage.map((c) => c.damage)).toEqual([0, 0]);
    expect(migrated.money).toBe(8);
    expect(gameStateSchema.safeParse(migrated).success).toBe(true);
  });
});

describe('миграция v13 → v14', () => {
  it('добавляет курсы, сбрасывает открытые предложения, старые сделки — в иенах по курсу 1', () => {
    const lot = generateLots(auctions[0]!, 0, 'mig14')[0]!;
    const deal = { carId: 'x', modelId: 'm', dealerId: 'dealer_vadim', countryId: 'russia', soldAtMs: 0, salePrice: 1_234_000, cost: 1, freight: 1, profit: 5 };
    const offer = { carId: 'o', dealerId: 'dealer_vadim', offer: 1, ceiling: 2, found: false, roundsLeft: 3, expiresAtMs: 9, rng: 1 };
    const { fx: _f, ...rest } = fresh();
    const v13 = { ...rest, version: 13, money: 4, clock: { gameMs: 20 * 60_000 * 3 + 5, lastRealMs: 0 }, sales: { offers: { o: offer }, journal: [deal], stats: { deals: 1, profit: 5 } } };
    expect(lot).toBeDefined();
    const migrated = migrate(v13) as unknown as GameState;
    expect(migrated.version).toBe(STATE_VERSION);
    expect(migrated.sales.offers).toEqual({});
    expect(migrated.sales.journal[0]).toMatchObject({ currency: 'JPY', local: 1_234_000, rate: 1, fxEffect: 0, salePrice: 1_234_000 });
    expect(migrated.fx.paidThroughDay).toBe(3);
    expect(migrated.fx.rates.JPY).toBe(1);
    expect(migrated.money).toBe(4);
    expect(gameStateSchema.safeParse(migrated).success).toBe(true);
  });
});

describe('миграция v14 → v15', () => {
  it('добавляет пустые доверие и ожидаемые оплаты, остальное не трогает', () => {
    const { trust: _t, receivables: _r, ...rest } = fresh();
    const migrated = migrate({ ...rest, version: 14, money: 14 });
    expect(migrated).toMatchObject({ version: STATE_VERSION, money: 14, trust: {}, receivables: [] });
    expect(gameStateSchema.safeParse(migrated).success).toBe(true);
  });
});

describe('миграция v15 → v16', () => {
  it('добавляет пустые заказы дилеров, остальное не трогает', () => {
    const { orders: _o, ...rest } = fresh();
    const migrated = migrate({ ...rest, version: 15, money: 16 });
    expect(migrated).toMatchObject({ version: STATE_VERSION, money: 16, orders: { open: [], nextId: 1, generatedThroughDay: -1 } });
    expect(gameStateSchema.safeParse(migrated).success).toBe(true);
  });
});

describe('миграция v16 → v17', () => {
  it('старые заказы становятся принятыми заказами по описанию', () => {
    const old = { id: 'ord1', dealerId: 'dealer_vadim', carClass: 'hatch', minGrade: '4', price: 1_000_000, createdAtMs: 0, deadlineMs: 5 };
    const migrated = migrate({ ...fresh(), version: 16, orders: { open: [old], nextId: 2, generatedThroughDay: 0 } });
    expect(migrated).toMatchObject({ version: STATE_VERSION, orders: { open: [{ ...old, kind: 'desc', lot: null, budget: 0, commission: 0, accepted: true, advance: 0, buyByMs: 5 }] } });
    expect(gameStateSchema.safeParse(migrated).success).toBe(true);
  });
});

describe('миграция v17 → v18', () => {
  it('открывает всем первый зал, остальное не трогает', () => {
    const { halls: _h, ...rest } = fresh();
    const migrated = migrate({ ...rest, version: 17, money: 18 });
    expect(migrated).toMatchObject({ version: STATE_VERSION, money: 18, halls: { joined: ['tokyo_central'] } });
    expect(gameStateSchema.safeParse(migrated).success).toBe(true);
  });
});

describe('миграция v18 → v19', () => {
  it('добавляет пустые мировые события, остальное не трогает', () => {
    const { events: _e, ...rest } = fresh();
    const migrated = migrate({ ...rest, version: 18, money: 19 });
    expect(migrated).toMatchObject({ version: STATE_VERSION, money: 19, events: { active: [], generatedThroughDay: -1 } });
    expect(gameStateSchema.safeParse(migrated).success).toBe(true);
  });
});

describe('миграция v19 → v20', () => {
  it('добавляет пустые ежедневные задания, остальное не трогает', () => {
    const { quests: _q, ...rest } = fresh();
    const migrated = migrate({ ...rest, version: 19, money: 20 });
    expect(migrated).toMatchObject({ version: STATE_VERSION, money: 20, quests: { day: -1, active: [] } });
    expect(gameStateSchema.safeParse(migrated).success).toBe(true);
  });
});

describe('миграция v20 → v21', () => {
  it('добавляет пустой счёт с соперниками, остальное не трогает', () => {
    const { rivals: _r, ...rest } = fresh();
    const migrated = migrate({ ...rest, version: 20, money: 21 });
    expect(migrated).toMatchObject({ version: STATE_VERSION, money: 21, rivals: { stats: {}, day: -1, recent: [] } });
    expect(gameStateSchema.safeParse(migrated).success).toBe(true);
  });
});

describe('миграция v21 → v22', () => {
  it('новичку обучение включено, тому, кто уже продавал, — пропущено; остальное не трогает', () => {
    const { tutorial: _t, ...rest } = fresh();
    const rookie = migrate({ ...rest, version: 21, money: 22 });
    expect(rookie).toMatchObject({ version: STATE_VERSION, money: 22, tutorial: { skipped: false } });
    const veteran = migrate({ ...rest, version: 21, sales: { offers: {}, journal: [], stats: { deals: 3, profit: 1 } } });
    expect(veteran).toMatchObject({ tutorial: { skipped: true } });
    expect(gameStateSchema.safeParse(rookie).success).toBe(true);
  });
});

describe('миграция v22 → v23', () => {
  it('добавляет пустые заявки тендера, остальное не трогает', () => {
    const { tenders: _t, ...rest } = fresh();
    const migrated = migrate({ ...rest, version: 22, money: 23 });
    expect(migrated).toMatchObject({ version: STATE_VERSION, money: 23, tenders: { bids: [] } });
    expect(gameStateSchema.safeParse(migrated).success).toBe(true);
  });
});

describe('миграция v23 → v24', () => {
  it('добавляет пустые склады, остальное не трогает', () => {
    const { warehouses: _w, ...rest } = fresh();
    const migrated = migrate({ ...rest, version: 23, money: 24 });
    expect(migrated).toMatchObject({ version: STATE_VERSION, money: 24, warehouses: { owned: [], paidThroughDay: -1 } });
    expect(gameStateSchema.safeParse(migrated).success).toBe(true);
  });
});

describe('миграция v24 → v25', () => {
  it('добавляет пустой флот, остальное не трогает', () => {
    const { fleet: _f, ...rest } = fresh();
    const migrated = migrate({ ...rest, version: 24, money: 25 });
    expect(migrated).toMatchObject({ version: STATE_VERSION, money: 25, fleet: { owned: [], paidThroughDay: -1 } });
    expect(gameStateSchema.safeParse(migrated).success).toBe(true);
  });
});

describe('миграция v25 → v26', () => {
  it('добавляет пустые филиалы, остальное не трогает', () => {
    const { branches: _b, ...rest } = fresh();
    const migrated = migrate({ ...rest, version: 25, money: 26 });
    expect(migrated).toMatchObject({ version: STATE_VERSION, money: 26, branches: { owned: [], paidThroughDay: -1 } });
    expect(gameStateSchema.safeParse(migrated).success).toBe(true);
  });
});
