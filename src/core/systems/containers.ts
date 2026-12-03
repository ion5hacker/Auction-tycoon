import type { Container } from '../../schemas/containers';
import { containerFor, containerOf, containerQuote, containerSlots, loadBlock } from '../containers/info';
import type { GameEvent } from '../events';
import { book } from '../ledger';
import type { GameState } from '../state';
import { noop, type System, type SystemResult } from './types';

export type ContainerAction =
  /** Положить машину со склада в контейнер маршрута: в открытый с местом или в новый. Набрался — уходит сам, если хватает денег. */
  | { type: 'container.load'; carId: string; countryId: string; portId: string; carrierId: string }
  | { type: 'container.unload'; carId: string }
  /** Отправить контейнер сейчас, даже неполным (фрахт — за весь контейнер). */
  | { type: 'container.send'; containerId: string };

const withOpen = (s: GameState, open: Container[]): GameState => ({ ...s, containers: { ...s.containers, open } });

/** Отправка: каждая машина уходит в рейс со своей долей (перегон, порт, часть фрахта) и платит набежавшее хранение. */
function depart(state: GameState, container: Container): SystemResult {
  const q = containerQuote(state, container);
  if (!q || state.money < q.total) return noop(state);
  const full = container.carIds.length >= containerSlots(state);
  let s = withOpen(state, state.containers.open.filter((c) => c.id !== container.id));
  const events: GameEvent[] = [{ type: 'money.changed', delta: -q.total }];
  for (const row of q.cars) {
    const shipment = { countryId: container.countryId, portId: container.portId, carrierId: container.carrierId, departedAtMs: q.departsAtMs, arrivesAtMs: q.arrivesAtMs, fee: row.fee, insured: false, ...(row.storage > 0 ? { storage: row.storage } : {}) };
    s = { ...s, garage: s.garage.map((c) => (c.id === row.carId ? { ...c, status: 'shipping' as const, shipment } : c)) };
    s = book(book(s, 'freight', -row.fee, row.carId), 'storage', -row.storage, row.carId);
    events.push({ type: 'ship.sent', carId: row.carId, countryId: container.countryId });
  }
  events.push({ type: 'container.sent', containerId: container.id, countryId: container.countryId, cars: q.cars.length, full });
  return { state: s, events };
}

/**
 * Контейнеры: машины на одну страну через один порт одним перевозчиком собираются на складе в порту (и платят хранение),
 * пока контейнер не наберётся; полный уходит сам, неполный — по команде, но фрахт платит за весь. Смета — core/containers/info.ts.
 */
export const containersSystem: System<ContainerAction> = (state, action) => {
  switch (action?.type) {
    case 'container.load': {
      const route = { countryId: action.countryId, portId: action.portId, carrierId: action.carrierId };
      if (loadBlock(state, action.carId, route)) return noop(state);
      const found = containerFor(state, route);
      const box: Container = found
        ? { ...found, carIds: [...found.carIds, action.carId] }
        : { id: `ct${state.containers.nextId}`, ...route, carIds: [action.carId], openedAtMs: state.clock.gameMs };
      const open = found ? state.containers.open.map((c) => (c === found ? box : c)) : [...state.containers.open, box];
      const s: GameState = { ...state, containers: { open, nextId: state.containers.nextId + (found ? 0 : 1) } };
      if (box.carIds.length < containerSlots(s)) return { state: s, events: [] };
      const sent = depart(s, box);
      return sent.state === s ? { state: s, events: [] } : sent; // не хватает денег — полный ждёт команды «отправить»
    }
    case 'container.unload': {
      const box = containerOf(state, action.carId);
      if (!box) return noop(state);
      const left = box.carIds.filter((id) => id !== action.carId);
      return { state: withOpen(state, left.length ? state.containers.open.map((c) => (c === box ? { ...c, carIds: left } : c)) : state.containers.open.filter((c) => c !== box)), events: [] };
    }
    case 'container.send': {
      const box = state.containers.open.find((c) => c.id === action.containerId);
      return box ? depart(state, box) : noop(state);
    }
  }
  return noop(state);
};
