import { worldEventById } from '../../data';
import type { Effect } from '../../schemas/common';
import type { WorldEvent } from '../../schemas/events';
import type { GameState } from '../state';

/** Действующие сейчас события вместе с их описанием в данных и целью (дилер, сотрудник), если она есть. */
export function activeEvents(state: GameState): { event: WorldEvent; endMs: number; target?: string }[] {
  return state.events.active
    .filter((a) => a.endMs > state.clock.gameMs)
    .flatMap((a) => {
      const event = worldEventById.get(a.id);
      return event ? [{ event, endMs: a.endMs, target: a.target }] : [];
    });
}

/** Дилер пропал на время события (`vanishDealer`): долг списан, продать ему нельзя. */
export const dealerVanished = (state: GameState, dealerId: string): boolean =>
  activeEvents(state).some((a) => a.event.vanishDealer && a.target === dealerId);

/** Источник эффектов для core/effects.ts: бонусы и штрафы действующих событий. */
export const eventEffects = (state: GameState): Effect[] => activeEvents(state).flatMap((a) => a.event.effects ?? []);

/** Зал закрыт на время события: торгов нет. */
export const hallClosed = (state: GameState, hallId: string): boolean => activeEvents(state).some((a) => a.event.closesHall === hallId);
