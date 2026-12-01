import type { GameEvent } from '../core/events';
import type { GameAction } from '../core/game';
import type { GameState } from '../core/state';
import type { SoundId } from '../schemas/sounds';

/**
 * Какие звуки сыграть после шага игры: по событиям систем и по разнице состояний (перебивка — когда в торгах игрока
 * лидер сменился с игрока на другого; ядро для этого события не заводит) и по действию игрока. Чистая функция, без звука и DOM.
 */
export function soundsFor(events: readonly GameEvent[], before: GameState, after: GameState, action: GameAction | null = null): SoundId[] {
  const out = new Set<SoundId>();
  // The player's own bid: accepted — a click; refused (money, step, closed lot) — an error buzz.
  if (action?.type === 'bid.place') out.add(after.bidding !== before.bidding ? 'bid' : 'error');
  for (const e of events) {
    if (e.type === 'lot.closed') out.add(e.status === 'won' ? 'win' : 'hammer');
    else if (e.type === 'car.sold' || e.type === 'quest.done') out.add('money');
  }
  const prev = new Map(before.bidding.sessions.map((s) => [s.lot.id, s.leader] as const));
  const outbid = after.bidding.sessions.some((s) => s.by === 'player' && !s.dropped && prev.get(s.lot.id) === 'player' && s.leader !== 'player');
  if (outbid) out.add('outbid');
  return [...out];
}
