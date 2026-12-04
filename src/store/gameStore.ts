import { create } from 'zustand';
import type { CrewTask } from '../schemas/staff';
import { balance } from '../data';
import { advanceClock, hoursToMs } from '../core/clock';
import { createInitialState, type GameState } from '../core/state';
import type { Lot } from '../core/lots/types';
import { applyAction, type GameAction } from '../core/game';
import { advanceTo } from '../core/offline/advance';
import type { GameEvent } from '../core/events';
import { buildReport, type OfflineReport } from '../core/offline/report';
import type { AuctionHall } from '../schemas/auctions';
import type { StoryCue } from '../schemas/story';

export type Tab = 'office' | 'auction' | 'garage' | 'shipping' | 'dealers' | 'orders';
export const TABS: readonly Tab[] = ['office', 'auction', 'garage', 'shipping', 'dealers', 'orders'];

/** Источник реального времени; в тестах подменяется, чтобы управлять торгами. */
export const time = { now: (): number => Date.now() };

export interface GameStore {
  game: GameState;
  tab: Tab;
  /** Предыдущая вкладка: «Назад» с упавшего экрана. */
  prevTab: Tab;
  /** false — сейв не удалось прочитать; автосейв отключён, чтобы не затереть его. */
  saveEnabled: boolean;
  setTab(tab: Tab): void;
  /** Сводка «пока тебя не было» (null — нечего показывать или уже закрыта). */
  report: OfflineReport | null;
  dismissReport(): void;
  /** Как `tick`, но если игрока не было достаточно долго — собирает сводку из событий догона. */
  catchUp(nowMs: number): void;
  setGame(game: GameState): void;
  /**
   * Заменить игру сохранённой копией (резервной или из строки): без офлайн-прогресса за время, пока копия лежала,
   * автосейв снова включается (так лечится и повреждённый основной сейв).
   */
  restore(game: GameState): void;
  /** Новая игра с нуля (после банкротства): старый сейв перезаписывается, резервные копии остаются. */
  newGame(): void;
  /** Двигает игровые часы до `nowMs` (с лимитом офлайн-прогресса из balance.json). */
  tick(nowMs: number): void;
  setSaveEnabled(on: boolean): void;
  /** Входит в живые торги по лоту (ставки — руками; автоторги — поручение биддеру). */
  startBid(lot: Lot, hall: AuctionHall): void;
  /** Бросить лот: перестать торговать (лидирующая ставка остаётся в силе до итога). */
  dropBid(lotId: string): void;
  /** Вернуться в брошенный лот, пока торги идут. */
  rejoinBid(lotId: string): void;
  /** Предложение продавцу по непроданному лоту / принятие встречной цены. */
  offer(lotId: string, offer: number): void;
  acceptCounter(lotId: string): void;
  /** Оплата выигранной машины (списание полной стоимости, машина на склад). */
  pay(lotId: string): void;
  /** Отправка машины со склада в страну. */
  shipCar(carId: string, countryId: string, portId: string, carrierId: string, insured?: boolean): void;
  /** Заплатить таможне штраф и забрать задержанную машину. */
  releaseCar(carId: string): void;
  /** Ремонт: подготовка на складе (оценка выше) или устранение повреждения в пути. */
  repairCar(carId: string, kind: 'grade' | 'damage'): void;
  /** Продажа: показать машину дилеру, назвать цену, принять его предложение. */
  openSale(carId: string, dealerId: string): void;
  askPrice(carId: string, price: number): void;
  acceptOffer(carId: string): void;
  /** Оставить прибывшую машину себе: в гараж-коллекцию вместо продажи. */
  keepCar(carId: string): void;
  loadContainer(carId: string, countryId: string, portId: string, carrierId: string): void;
  unloadContainer(carId: string): void;
  sendContainer(containerId: string): void;
  /** Заказ дилера: отдать подходящую машину по фиксированной цене. */
  fulfillOrder(orderId: string, carId: string): void;
  /** Принять заказ по лоту (получить аванс, если дилер платит вперёд). */
  acceptOrder(orderId: string): void;
  /** Крупный контракт: принять (уплатить залог) и сдать подходящую машину. */
  acceptContract(contractId: string): void;
  deliverContract(contractId: string, carId: string): void;
  /** Вступить в зал (платится членский взнос). */
  joinHall(hallId: string): void;
  /** Поручение биддеру: торговать лот до лимита / снять поручение. */
  placeOrder(lot: Lot, limit: number): void;
  /** Несколько поручений разом (по порядку; не прошедшие проверку пропускаются). */
  placeOrders(items: readonly { lot: Lot; limit: number }[]): void;
  cancelOrder(lotId: string): void;
  /** Кредиты: взять в банке, вернуть (частично или целиком). */
  takeLoan(bankId: string, amount: number): void;
  repayLoan(loanId: string, amount: number): void;
  /** Купить перк за очки. */
  buyPerk(perkId: string): void;
  /** Офис: переезд, покупка и продажа мебели. */
  upgradeOffice(): void;
  buyFurniture(furnitureId: string): void;
  sellFurniture(furnitureId: string): void;
  /** Найм и увольнение сотрудника. */
  hireStaff(roleId: string): void;
  fireStaff(employeeId: string): void;
  /** Отправить сотрудника на обучение до следующего уровня. */
  trainStaff(employeeId: string): void;
  /** Отправить уставшего сотрудника в отпуск (усталость снимается). */
  restStaff(employeeId: string): void;
  /** Задание закупщику (правило) или агенту (страна и порог). */
  setStaffTask(employeeId: string, task: CrewTask): void;
  /** Ставка игрока: сначала догоняем время, потом ставим. */
  placeBid(lotId: string): void;
  /** Филиал в стране дилера: открыть / закрыть. */
  openBranch(branchId: string): void;
  closeBranch(branchId: string): void;
  /** Своё судно: купить / продать. */
  buyShip(carrierId: string): void;
  sellShip(carrierId: string): void;
  /** Свой склад в порту: купить / продать. */
  buyWarehouse(id: string): void;
  sellWarehouse(id: string): void;
  /** Тендерный зал: подать закрытую заявку на лот / отозвать её. */
  placeTender(lot: Lot, hall: AuctionHall, amount: number): void;
  cancelTender(lotId: string): void;
  /** Отказаться от обучения. */
  skipTutorial(): void;
  /** Сюжетная сцена досмотрена или пропущена. */
  closeScene(sceneId: string): void;
  /** Интерфейс показал то, на что есть сцена. */
  storyCue(cue: StoryCue): void;
  /** Показать сцену ещё раз. */
  replayScene(sceneId: string): void;
}

/**
 * Слушатели шагов игры (звук, вибрация): события систем и состояние до/после; `action` — действие игрока, null — тик.
 * Офлайн-догон шагом не считается: возвращение в игру не должно греметь накопившимися звуками.
 */
export type GameStepListener = (events: readonly GameEvent[], before: GameState, after: GameState, action: GameAction | null) => void;
const stepListeners = new Set<GameStepListener>();
export function onGameStep(fn: GameStepListener): () => void {
  stepListeners.add(fn);
  return () => stepListeners.delete(fn);
}
function emitStep(events: readonly GameEvent[], before: GameState, after: GameState, action: GameAction | null): void {
  for (const fn of stepListeners) {
    try {
      fn(events, before, after, action);
    } catch (err) {
      console.error('game step listener failed', err); // a broken listener never stops the game
    }
  }
}

/** Сначала догоняем реальное время, потом применяем действие. */
function dispatch(action: GameAction): void {
  useGame.getState().tick(time.now());
  const before = useGame.getState().game;
  const r = applyAction(before, action);
  useGame.setState({ game: r.state });
  emitStep(r.events, before, r.state, action);
}

export const useGame = create<GameStore>((set, get) => ({
  game: createInitialState('new', 0),
  tab: 'office',
  prevTab: 'office',
  saveEnabled: true,
  setTab: (tab) => set((s) => (tab === s.tab ? s : { tab, prevTab: s.tab })),
  report: null,
  dismissReport: () => set({ report: null }),
  catchUp: (nowMs) =>
    set((s) => {
      const adv = advanceClock(s.game.clock, nowMs, hoursToMs(balance.maxOfflineHours), balance.clockJumpSeconds * 1000);
      const before = s.game;
      const r = advanceTo(s.game, adv.clock);
      const away = adv.elapsedMs >= balance.offlineReport.minAwayMinutes * 60_000;
      return { game: r.state, report: away ? buildReport(before, r.state, r.events, adv.elapsedMs, adv.capped) : s.report };
    }),
  setGame: (game) => set({ game }),
  newGame: () => {
    const now = time.now();
    set({ game: createInitialState(`run-${now}`, now), saveEnabled: true, report: null, tab: 'office' });
  },
  restore: (game) => set({ game: { ...game, clock: { ...game.clock, lastRealMs: time.now() } }, saveEnabled: true, report: null }),
  tick: (nowMs) => {
    const before = get().game;
    const clock = advanceClock(before.clock, nowMs, hoursToMs(balance.maxOfflineHours), balance.clockJumpSeconds * 1000).clock;
    const r = advanceTo(before, clock);
    set({ game: r.state });
    emitStep(r.events, before, r.state, null);
  },
  setSaveEnabled: (saveEnabled) => set({ saveEnabled }),
  startBid: (lot, hall) => dispatch({ type: 'bid.start', lot, hall }),
  dropBid: (lotId) => dispatch({ type: 'bid.drop', lotId }),
  rejoinBid: (lotId) => dispatch({ type: 'bid.rejoin', lotId }),
  offer: (lotId, offer) => dispatch({ type: 'neg.offer', lotId, offer }),
  acceptCounter: (lotId) => dispatch({ type: 'neg.accept', lotId }),
  pay: (lotId) => dispatch({ type: 'pay.purchase', lotId }),
  releaseCar: (carId) => dispatch({ type: 'ship.release', carId }),
  keepCar: (carId) => dispatch({ type: 'collection.keep', carId }),
  loadContainer: (carId, countryId, portId, carrierId) => dispatch({ type: 'container.load', carId, countryId, portId, carrierId }),
  unloadContainer: (carId) => dispatch({ type: 'container.unload', carId }),
  sendContainer: (containerId) => dispatch({ type: 'container.send', containerId }),
  repairCar: (carId, kind) => dispatch({ type: 'repair.start', carId, kind }),
  shipCar: (carId, countryId, portId, carrierId, insured = false) => dispatch({ type: 'ship.dispatch', carId, countryId, portId, carrierId, insured }),
  openSale: (carId, dealerId) => dispatch({ type: 'sale.open', carId, dealerId }),
  askPrice: (carId, price) => dispatch({ type: 'sale.ask', carId, price }),
  acceptOffer: (carId) => dispatch({ type: 'sale.accept', carId }),
  fulfillOrder: (orderId, carId) => dispatch({ type: 'order.fulfill', orderId, carId }),
  joinHall: (hallId) => dispatch({ type: 'hall.join', hallId }),
  acceptOrder: (orderId) => dispatch({ type: 'order.accept', orderId }),
  acceptContract: (contractId) => dispatch({ type: 'contract.accept', contractId }),
  deliverContract: (contractId, carId) => dispatch({ type: 'contract.deliver', contractId, carId }),
  placeOrder: (lot, limit) => dispatch({ type: 'bidder.place', lot, limit }),
  placeOrders: (items) => {
    useGame.getState().tick(time.now());
    useGame.setState((s) => ({ game: items.reduce((g, { lot, limit }) => applyAction(g, { type: 'bidder.place', lot, limit }).state, s.game) }));
  },
  cancelOrder: (lotId) => dispatch({ type: 'bidder.cancel', lotId }),
  takeLoan: (bankId, amount) => dispatch({ type: 'loan.take', bankId, amount }),
  repayLoan: (loanId, amount) => dispatch({ type: 'loan.repay', loanId, amount }),
  buyPerk: (perkId) => dispatch({ type: 'perk.buy', perkId }),
  upgradeOffice: () => dispatch({ type: 'office.upgrade' }),
  buyFurniture: (furnitureId) => dispatch({ type: 'office.buy', furnitureId }),
  sellFurniture: (furnitureId) => dispatch({ type: 'office.sell', furnitureId }),
  hireStaff: (roleId) => dispatch({ type: 'staff.hire', roleId }),
  fireStaff: (employeeId) => dispatch({ type: 'staff.fire', employeeId }),
  trainStaff: (employeeId) => dispatch({ type: 'staff.train', employeeId }),
  restStaff: (employeeId) => dispatch({ type: 'staff.rest', employeeId }),
  setStaffTask: (employeeId, task) => dispatch({ type: 'staff.task', employeeId, task }),
  placeBid: (lotId) => dispatch({ type: 'bid.place', lotId }),
  openBranch: (branchId) => dispatch({ type: 'branch.buy', branchId }),
  closeBranch: (branchId) => dispatch({ type: 'branch.sell', branchId }),
  buyShip: (carrierId) => dispatch({ type: 'fleet.buy', carrierId }),
  sellShip: (carrierId) => dispatch({ type: 'fleet.sell', carrierId }),
  buyWarehouse: (warehouseId) => dispatch({ type: 'warehouse.buy', warehouseId }),
  sellWarehouse: (warehouseId) => dispatch({ type: 'warehouse.sell', warehouseId }),
  placeTender: (lot, hall, amount) => dispatch({ type: 'tender.bid', lot, hall, amount }),
  cancelTender: (lotId) => dispatch({ type: 'tender.cancel', lotId }),
  skipTutorial: () => dispatch({ type: 'tutorial.skip' }),
  closeScene: (sceneId) => dispatch({ type: 'story.close', sceneId }),
  // A cue does not depend on time: no catch-up tick, and no store update when the scene already played.
  storyCue: (cue) =>
    set((s) => {
      const game = applyAction(s.game, { type: 'story.cue', cue }).state;
      return game === s.game ? s : { game };
    }),
  replayScene: (sceneId) => dispatch({ type: 'story.replay', sceneId }),
}));
