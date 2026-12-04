import { balance, currencies } from '../data';
import type { BiddingState, Purchase } from './bidding/types';
import type { Car } from './logistics/types';
import type { BidderState } from './bidder/types';
import type { EventsState } from '../schemas/events';
import type { QuestsState } from '../schemas/quests';
import type { RivalsState } from '../schemas/rivals';
import type { AchievementsState, CollectionState } from '../schemas/achievements';
import type { TendersState } from '../schemas/tenders';
import type { OwnedState } from '../schemas/common';
import type { FxState } from '../schemas/currencies';
import type { LoansState } from '../schemas/banks';
import type { ContractsState } from '../schemas/contracts';
import type { PerksState } from '../schemas/perks';
import type { OfficeState } from '../schemas/offices';
import type { CrewState, StaffState } from '../schemas/staff';
import type { StoryState } from '../schemas/story';
import type { MarketState } from '../schemas/market';
import type { LedgerEntry, OrdersState, Receivable, SalesState } from './sales/types';
import { createClock, type ClockState } from './clock';
import { seedToState, type RngState } from './rng';
import { storyTick } from './story/queue';
import type { ContainersState } from '../schemas/containers';

/** Текущая версия формата сейва. Меняешь GameState — подними и добавь миграцию. */
export const STATE_VERSION = 48;

/** Единственный источник правды: сериализуемый объект без функций и классов. */
export interface GameState {
  version: number;
  seed: string;
  rng: RngState;
  clock: ClockState;
  /** Деньги игрока, целые йены. */
  money: number;
  /** Уровень игрока и опыт. */
  level: number;
  xp: number;
  /** Ранг компании (1–6), открывает контент. */
  rank: number;
  reputation: number;
  /** Идущие торги, итоги лотов и переговоры (v2, автоставка и переговоры — v3). */
  bidding: BiddingState;
  /** Выигранные машины; оплата и склад — следующая задача (v2). */
  purchases: Purchase[];
  /** Оплаченные машины: склад, суда, прибывшие (v4). */
  garage: Car[];
  /** Продажи: предложения дилеров, журнал сделок, итоги (v5). */
  sales: SalesState;
  /** Книга учёта денег по машинам, для сводки дня (v5). */
  ledger: LedgerEntry[];
  /** Нанятые сотрудники и учёт зарплаты (v6). */
  staff: StaffState;
  /** Поручения биддеру (v7). */
  bidder: BidderState;
  /** Офис: уровень, мебель, аренда (v9). */
  office: OfficeState;
  /** Купленные перки (v10). Очки: уровень − 1 − потрачено. */
  perks: PerksState;
  /** Кредиты (v11). */
  loans: LoansState;
  /** Курсы валют (v14): колеблются по дням, ничем не фиксируются. */
  fx: FxState;
  /** Доверие дилеров 0–100 по id (v15); нет записи — 0. */
  trust: Record<string, number>;
  /** Деньги за проданные машины, которые дилер ещё не заплатил (v15). */
  receivables: Receivable[];
  /** Заказы дилеров по описанию (v16). */
  orders: OrdersState;
  /** Крупные контракты (эндгейм, v48): предложенные и принятые. */
  contracts: ContractsState;
  /** Залы, в которые игрок вступил (v18): взнос платится один раз. */
  halls: { joined: string[] };
  /** Мировые события: действующие и последний день розыгрыша (v19). */
  events: EventsState;
  /** Ежедневные задания: день набора и прогресс (v20). */
  quests: QuestsState;
  /** Соперники: счёт и кошельки по id (v21, кошелёк и память — v40), память о моделях игрока. */
  rivals: RivalsState;
  /** Обучение: игрок отказался (v22); сколько шагов уже пройдено (v37) — пройденный шаг не возвращается. */
  tutorial: { skipped: boolean; reached: number };
  /** Заявки игрока в тендерных залах (v23). */
  tenders: TendersState;
  /** Свои склады в портах: купленные и день, по который аренда оплачена (v24). */
  warehouses: OwnedState;
  /** Свои суда: купленные (id перевозчиков с `own`) и день, по который содержание оплачено (v25). */
  fleet: OwnedState;
  /** Филиалы в странах дилеров: открытые и день, по который аренда оплачена (v26). */
  branches: OwnedState;
  /** Сюжет: сыгранные сцены и очередь на показ (v30). */
  story: StoryState;
  /** Насыщение рынка: недавно завезённые модели по странам (v31). */
  market: MarketState;
  /** Гараж-коллекция: машины, оставленные себе (v41). */
  collection: CollectionState;
  /** Достижения, наследие Гэна и статистика (v41). */
  achievements: AchievementsState;
  /** Банкротство (v42): день и долг; null — компания жива. После банкротства игра не меняется — только новая игра. */
  bankruptcy: { day: number; debt: number } | null;
  /** Работа штата за день: сколько дел сделал каждый сотрудник (v43). */
  crew: CrewState;
  /** Контейнеры в сборке (v45): машины ждут на складе в порту, пока контейнер не наберётся или его не отправят неполным. */
  containers: ContainersState;
}

/** Базовые курсы всех валют: стартовые значения. */
export const baseRates = (): Record<string, number> => Object.fromEntries(currencies.map((c) => [c.id, c.baseRate]));

/** Новая игра: сюжетная очередь уже собрана (пролог и первый шаг обучения), поэтому тик без действий её не меняет. */
export function createInitialState(seed: string, nowMs: number): GameState {
  return storyTick(blankState(seed, nowMs));
}

function blankState(seed: string, nowMs: number): GameState {
  return {
    version: STATE_VERSION,
    seed,
    rng: seedToState(seed),
    clock: createClock(nowMs),
    money: balance.startMoney,
    level: 1,
    xp: 0,
    rank: 1,
    reputation: 0,
    bidding: { sessions: [], results: {} },
    purchases: [],
    garage: [],
    sales: { offers: {}, journal: [], stats: { deals: 0, profit: 0 } },
    ledger: [],
    staff: { hired: [], hiredTotal: 0, paidThroughDay: -1, load: { day: -1, lots: 0, overdue: 0 } },
    bidder: { orders: [] },
    office: { level: 1, furniture: [], paidThroughDay: -1 },
    perks: { owned: [] },
    loans: { items: [], taken: 0, paidThroughDay: -1 },
    fx: { rates: baseRates(), prev: baseRates(), paidThroughDay: 0 },
    trust: {},
    receivables: [],
    orders: { open: [], nextId: 1, generatedThroughDay: -1 },
    contracts: { list: [], nextId: 1, lastOfferDay: -1000 },
    halls: { joined: ['tokyo_central'] },
    events: { active: [], generatedThroughDay: -1 },
    quests: { day: -1, active: [] },
    rivals: { stats: {}, day: -1, recent: [] },
    tutorial: { skipped: false, reached: 0 },
    tenders: { bids: [] },
    warehouses: { owned: [], paidThroughDay: -1 },
    fleet: { owned: [], paidThroughDay: -1 },
    branches: { owned: [], paidThroughDay: -1 },
    story: { seen: [], queue: [], postcardDay: null },
    market: { stock: {} },
    collection: { cars: [] },
    achievements: { done: [], legacyDone: false, best: null, worst: null, models: [], countries: [] },
    bankruptcy: null,
    crew: { day: -1, done: {}, work: { order: 0, pay: 0, ship: 0, sell: 0, repay: 0 }, log: [] },
    containers: { open: [], nextId: 1 },
  };
}
