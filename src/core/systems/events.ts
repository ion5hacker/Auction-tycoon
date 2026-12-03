import { balance, currencyById, dealers, worldEvents } from '../../data';
import type { WorldEvent } from '../../schemas/events';
import { meetsRequires } from '../requires';
import { Rng, weightedIndex } from '../rng';
import type { GameState } from '../state';
import { noop, type System, type SystemResult } from './types';
import { DAY_MS, dayAt, monthOfDay } from '../day';

export type WorldEventAction =
  | { type: 'event.tick' }
  /** Офлайн-догон: дни до `throughDay` включительно событий не разыгрывают. */
  | { type: 'event.skip'; throughDay: number };

/** Курс после скачка: не дальше `maxDeviation` от базового, как и у обычного дрейфа. */
function shock(state: GameState, code: string, mult: number): GameState {
  const c = currencyById.get(code);
  if (!c) return state;
  const dev = balance.fx.maxDeviation;
  const rate = Math.min(c.baseRate * (1 + dev), Math.max(c.baseRate * (1 - dev), (state.fx.rates[code] ?? c.baseRate) * mult));
  return { ...state, fx: { ...state.fx, rates: { ...state.fx.rates, [code]: rate } } };
}

/**
 * Цель события, если она нужна: `vanishDealer` — дилер с самым большим ожидаемым долгом, `poach` — лучший работающий
 * сотрудник (выше уровень, раньше нанят). undefined — цели нет, событие не выпадает; null — цель не нужна.
 */
function targetOf(state: GameState, e: WorldEvent): string | null | undefined {
  if (e.vanishDealer) {
    const owed = (id: string) => state.receivables.filter((r) => r.dealerId === id).reduce((s, r) => s + r.amount, 0);
    const best = dealers.map((d) => ({ id: d.id, sum: owed(d.id) })).filter((d) => d.sum > 0).sort((a, b) => b.sum - a.sum)[0];
    return best?.id;
  }
  if (e.poach) {
    const working = state.staff.hired.filter((x) => !x.trainingUntilMs && !x.restUntilMs);
    return [...working].sort((a, b) => b.level - a.level || a.hiredAtMs - b.hiredAtMs)[0]?.id;
  }
  return null;
}

/**
 * Мировые события: раз в игровой день с шансом `events.chancePerDay` начинается одно (вес по данным),
 * пока открыт ранг из `events.requires`. Бросок — от (сид, день): не зависит от частоты тиков. Офлайн-дни не догоняются
 * (`event.skip` перед догоном шагами, см. core/offline/advance.ts).
 */
export const eventsSystem: System<WorldEventAction> = (state, action) => {
  if (action?.type === 'event.skip') {
    return action.throughDay > state.events.generatedThroughDay ? { state: { ...state, events: { ...state.events, generatedThroughDay: action.throughDay } }, events: [] } : noop(state);
  }
  if (action?.type !== 'event.tick') return noop(state);
  const now = state.clock.gameMs;
  const events: SystemResult['events'] = [];
  let s = state;
  const ended = s.events.active.filter((a) => a.endMs <= now);
  if (ended.length > 0) {
    s = { ...s, events: { ...s.events, active: s.events.active.filter((a) => a.endMs > now) } };
    for (const a of ended) events.push({ type: 'world.ended', eventId: a.id });
  }
  const day = dayAt(now);
  if (day > s.events.generatedThroughDay && meetsRequires(s, balance.events.requires)) {
    const rng = Rng.from(`${s.seed}:events:${day}`);
    const roll = rng.float();
    const pickRoll = rng.float();
    const daysRoll = rng.float();
    s = { ...s, events: { ...s.events, generatedThroughDay: day } };
    // Кандидаты: не идёт сейчас, подходит по сезону и (если нужна) есть цель.
    const month = monthOfDay(day);
    const free = worldEvents.filter((e) => !s.events.active.some((a) => a.id === e.id) && (!e.months || e.months.includes(month)) && targetOf(s, e) !== undefined);
    if (roll < balance.events.chancePerDay && free.length > 0) {
      const e = free[weightedIndex(pickRoll, free.map((x) => x.weight))]!;
      const days = e.days.min + Math.floor(daysRoll * (e.days.max - e.days.min + 1));
      const target = targetOf(s, e) ?? undefined;
      const active = { id: e.id, startMs: now, endMs: now + days * DAY_MS, ...(target ? { target } : {}) };
      s = { ...s, events: { ...s.events, active: [...s.events.active, active] } };
      if (e.fxShock) s = shock(s, e.fxShock.currency, e.fxShock.mult);
      events.push({ type: 'world.started', eventId: e.id, ...(target ? { target } : {}) });
    }
  }
  return s === state ? noop(state) : { state: s, events };
};
