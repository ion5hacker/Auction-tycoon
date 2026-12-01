import { useRef } from 'preact/hooks';
import type { GameState } from '../core/state';
import { useGame } from '../store/gameStore';

/**
 * A value derived from the game that re-renders the component only when its content changes, not on every tick.
 * The selector still runs on each store update, but a result with the same content (same JSON) keeps the previous
 * reference, so the store sees no change. Meant for small plain data: price rows, reports, scene items.
 */
export function useGameValue<T>(derive: (game: GameState) => T): T {
  const last = useRef<{ json: string | undefined; value: T } | null>(null);
  return useGame((s) => {
    const value = derive(s.game);
    const json = JSON.stringify(value);
    if (last.current && last.current.json === json) return last.current.value;
    last.current = { json, value };
    return value;
  });
}
