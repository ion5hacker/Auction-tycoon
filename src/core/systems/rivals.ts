import { balance, cars, rivalById, rivals } from '../../data';
import type { Rival, RivalStat, RivalsState } from '../../schemas/rivals';
import { rivalIdOf } from '../bidding/npc';
import { gameDay } from '../day';
import type { GameEvent } from '../events';
import { rivalStat, rivalsOpen } from '../rivals/info';
import { Rng } from '../rng';
import { roundDown } from '../round';
import type { GameState } from '../state';
import { noop, type System } from './types';

export type RivalAction = { type: 'rival.events'; events: readonly GameEvent[] } | { type: 'rival.tick' };

const PRICE_STEP = 10_000;

/**
 * Соперники живут своей жизнью.
 * - `rival.events` (роутер раздаёт события торгов): соперник закрыл лот за собой — победа, трата из кошелька и «увёл у тебя»;
 *   игрок обошёл соперника (`rival.beaten`) — счёт; игрок выиграл лот (`lot.won`) — модель в память (на неё начнут охотиться).
 * - `rival.tick`: за каждый прошедший игровой день кошелёк пополняется до потолка, и соперник покупает до `buysPerDay`
 *   машин любимых классов на торгах, где игрока нет. ГСЧ — от (сид, день), общий ГСЧ игры не трогается.
 */
export const rivalsSystem: System<RivalAction> = (state, action) => {
  if (action?.type === 'rival.events') return countEvents(state, action.events);
  if (action?.type === 'rival.tick') return tick(state);
  return noop(state);
};

function countEvents(state: GameState, events: readonly GameEvent[]) {
  let rv = state.rivals;
  const bump = (r: Rival, f: (s: RivalStat) => RivalStat) => {
    rv = { ...rv, stats: { ...rv.stats, [r.id]: f(rv.stats[r.id] ?? rivalStat(state, r)) } };
  };
  for (const e of events) {
    if (e.type === 'lot.closed' && e.status === 'lost') {
      const r = rivalById.get(rivalIdOf(e.leader) ?? '');
      if (r) bump(r, (s) => ({ ...s, wins: s.wins + 1, taken: s.taken + 1, spent: s.spent + e.price, budget: Math.max(0, s.budget - e.price) }));
    } else if (e.type === 'rival.beaten') {
      const r = rivalById.get(e.rivalId);
      if (r) bump(r, (s) => ({ ...s, beaten: s.beaten + 1 }));
    } else if (e.type === 'lot.won') {
      rv = { ...rv, recent: [...rv.recent, e.modelId].slice(-balance.rivals.hunt.memory) };
    }
  }
  return rv === state.rivals ? noop(state) : { state: { ...state, rivals: rv }, events: [] };
}

function tick(state: GameState) {
  const today = gameDay(state);
  const rv = state.rivals;
  if (rv.day >= today || !rivalsOpen(state)) return noop(state);
  // Первый тик открытых соперников: отсчёт дней с сегодняшнего, задним числом кошельки не копятся.
  if (rv.day < 0) return { state: { ...state, rivals: { ...rv, day: today } }, events: [] };
  const stats: RivalsState['stats'] = { ...rv.stats };
  for (let day = Math.max(rv.day + 1, today - balance.rivals.catchUpDays + 1); day <= today; day++) {
    const rng = Rng.from(`${state.seed}:rivals:${day}`);
    for (const r of rivals) stats[r.id] = liveDay(stats[r.id] ?? rivalStat(state, r), r, rng);
  }
  return { state: { ...state, rivals: { ...rv, stats, day: today } }, events: [] };
}

/** Один день соперника: пополнение кошелька, затем покупки вне глаз игрока (на что хватает денег). */
function liveDay(s: RivalStat, r: Rival, rng: Rng): RivalStat {
  const pool = cars.filter((c) => r.favoriteClasses.includes(c.class));
  const { min, max } = balance.rivals.buyPrice;
  let next = { ...s, budget: Math.min(r.budget.cap, s.budget + r.budget.daily) };
  const buys = rng.int(0, r.buysPerDay);
  for (let i = 0; i < buys && pool.length > 0; i++) {
    const car = rng.pick(pool);
    const price = roundDown(car.basePrice * (min + rng.float() * (max - min)), PRICE_STEP);
    if (price > next.budget) continue;
    next = { ...next, wins: next.wins + 1, spent: next.spent + price, budget: next.budget - price };
  }
  return next;
}
