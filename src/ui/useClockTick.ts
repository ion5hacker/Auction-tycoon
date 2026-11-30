import { useEffect } from 'preact/hooks';
import { time, useGame } from '../store/gameStore';

/** While `active`, advance the game clock every `ms` so timers (shipping, auctions) move on screen. */
export function useClockTick(active: boolean, ms = 1000): void {
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => useGame.getState().tick(time.now()), ms);
    return () => clearInterval(id);
  }, [active, ms]);
}
