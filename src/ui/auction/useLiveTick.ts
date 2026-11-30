import { useGame } from '../../store/gameStore';
import { useClockTick } from '../useClockTick';

/** While a live auction runs, advance the game clock (and bidders) several times per second. */
export function useLiveTick(): void {
  useClockTick(useGame((s) => s.game.bidding.session !== null), 200);
}
