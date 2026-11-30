import { useEffect } from 'preact/hooks';
import { time, useGame } from '../../store/gameStore';

const TICK_MS = 200;

/** While a live auction runs, advance the game clock (and NPC bids) several times per second. */
export function useLiveTick(): void {
  const live = useGame((s) => s.game.bidding.session !== null);
  useEffect(() => {
    if (!live) return;
    const id = setInterval(() => useGame.getState().tick(time.now()), TICK_MS);
    return () => clearInterval(id);
  }, [live]);
}
