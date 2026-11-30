import { balance, quests } from '../../data';
import { dayOf } from '../clock';
import type { GameEvent } from '../events';
import { addLedger } from '../ledger';
import { meetsRequires } from '../requires';
import { Rng } from '../rng';
import type { GameState } from '../state';
import { noop, type System, type SystemResult } from './types';

export type QuestAction = { type: 'quest.tick' } | { type: 'quest.events'; events: readonly GameEvent[] };

const dayMs = (): number => balance.dayLengthMinutes * 60_000;

/** Набор на день: детерминирован от (сид, день); задания, чьи условия не выполнены, не выпадают. */
function pickQuests(state: GameState, day: number) {
  const rng = Rng.from(`${state.seed}:quests:${day}`);
  const pool = quests.filter((q) => !q.requires || meetsRequires(state, q.requires));
  const picked: typeof pool = [];
  while (picked.length < balance.quests.perDay && pool.length > 0) picked.push(pool.splice(Math.floor(rng.float() * pool.length), 1)[0]!);
  return picked.map((q) => ({ id: q.id, progress: 0, done: false }));
}

/** Новый день — новый набор (невыполненное сгорает). Пока не открыты по условию из данных — набора нет и состояние не меняется. */
function ensureDay(state: GameState): GameState {
  const day = dayOf(state.clock.gameMs, dayMs());
  if (day === state.quests.day || !meetsRequires(state, balance.quests.requires)) return state;
  return { ...state, quests: { day, active: pickQuests(state, day) } };
}

/** Событие засчитывается заданию? */
const counts = (q: (typeof quests)[number], e: GameEvent): boolean =>
  e.type === q.event && (!q.profitable || (e.type === 'car.sold' && e.profit > 0));

/**

 * Ежедневные задания. События других систем (`lot.won`, `car.sold`, `order.done`) приходят от роутера:
 * прогресс растёт, по достижении цели награда выдаётся сразу (деньги — в книгу учёта, опыт — через `quest.done`).
 */
export const questsSystem: System<QuestAction> = (state, action) => {
  if (action?.type === 'quest.tick') {
    const s = ensureDay(state);
    return s === state ? noop(state) : { state: s, events: [] };
  }
  if (action?.type !== 'quest.events') return noop(state);
  // Набор создаёт только тик (`quest.tick`): событие устаревшего дня не засчитывается, первая продажа — не в зачёт.
  if (state.quests.day !== dayOf(state.clock.gameMs, dayMs())) return noop(state);
  let s = state;
  const events: SystemResult['events'] = [];
  const active = s.quests.active.map((p) => {
    const q = quests.find((x) => x.id === p.id);
    if (!q || p.done) return p;
    const n = action.events.filter((e) => counts(q, e)).length;
    if (n === 0) return p;
    const progress = Math.min(q.goal, p.progress + n);
    if (progress < q.goal) return { ...p, progress };
    s = { ...s, money: s.money + q.reward.money };
    if (q.reward.money > 0) s = addLedger(s, { atMs: s.clock.gameMs, kind: 'sale', amount: q.reward.money, carId: q.id });
    events.push({ type: 'quest.done', questId: q.id, money: q.reward.money, xp: q.reward.xp });
    if (q.reward.money > 0) events.push({ type: 'money.changed', delta: q.reward.money });
    return { ...p, progress, done: true };
  });
  const changed = s !== state || events.length > 0 || active.some((p, i) => p !== s.quests.active[i]);
  return changed ? { state: { ...s, quests: { ...s.quests, active } }, events } : noop(state);
};
