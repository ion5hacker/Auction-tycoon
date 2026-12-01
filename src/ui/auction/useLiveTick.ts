import { useGame } from '../../store/gameStore';
import { useClockTick } from '../useClockTick';

/** While any live auction runs, advance the game clock (and bidders) several times per second. */
export function useLiveTick(): void {
  useClockTick(useGame((s) => s.game.bidding.sessions.length > 0), 200);
}
