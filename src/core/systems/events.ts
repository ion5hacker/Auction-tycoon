import { balance, currencyById, worldEvents } from '../../data';
import { dayOf } from '../clock';
import { meetsRequires } from '../requires';
import { Rng } from '../rng';
import type { GameState } from '../state';
import { noop, type System, type SystemResult } from './types';

export type WorldEventAction = { type: 'event.tick' };

const dayMs = (): number => balance.dayLengthMinutes * 60_000;

/** Курс после скачка: не дальше `maxDeviation` от базового, как и у обычного дрейфа. */
function shock(state: GameState, code: string, mult: number): GameState {
  const c = currencyById.get(code);
  if (!c) return state;
  const dev = balance.fx.maxDeviation;
  const rate = Math.min(c.baseRate * (1 + dev), Math.max(c.baseRate * (1 - dev), (state.fx.rates[code] ?? c.baseRate) * mult));
  return { ...state, fx: { ...state.fx, rates: { ...state.fx.rates, [code]: rate } } };
}

/**
 * Мировые события: раз в игровой день с шансом `events.chancePerDay` начинается одно (вес по данным),
 * пока открыт ранг из `events.requires`. Бросок — от (сид, день): не зависит от частоты тиков. Офлайн-дни не догоняются.
 */
export const eventsSystem: System<WorldEventAction> = (state, action) => {
  if (action?.type !== 'event.tick') return noop(state);
  const now = state.clock.gameMs;
  const events: SystemResult['events'] = [];
  let s = state;
  const ended = s.events.active.filter((a) => a.endMs <= now);
  if (ended.length > 0) {
    s = { ...s, events: { ...s.events, active: s.events.active.filter((a) => a.endMs > now) } };
    for (const a of ended) events.push({ type: 'world.ended', eventId: a.id });
  }
  const day = dayOf(now, dayMs());
  if (day > s.events.generatedThroughDay && meetsRequires(s, balance.events.requires)) {
    const rng = Rng.from(`${s.seed}:events:${day}`);
    const roll = rng.float();
    const pickRoll = rng.float();
    const daysRoll = rng.float();
    s = { ...s, events: { ...s.events, generatedThroughDay: day } };
    const free = worldEvents.filter((e) => !s.events.active.some((a) => a.id === e.id));
    if (roll < balance.events.chancePerDay && free.length > 0) {
      let left = pickRoll * free.reduce((sum, e) => sum + e.weight, 0);
      const e = free.find((x) => (left -= x.weight) < 0) ?? free[free.length - 1]!;
      const days = e.days.min + Math.floor(daysRoll * (e.days.max - e.days.min + 1));
      s = { ...s, events: { ...s.events, active: [...s.events.active, { id: e.id, startMs: now, endMs: now + days * dayMs() }] } };
      if (e.fxShock) s = shock(s, e.fxShock.currency, e.fxShock.mult);
      events.push({ type: 'world.started', eventId: e.id });
    }
  }
  return s === state ? noop(state) : { state: s, events };
};
