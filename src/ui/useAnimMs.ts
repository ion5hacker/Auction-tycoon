import { useEffect, useRef, useState } from 'preact/hooks';

/** The viewer asked for less motion: animations stay on their first frame. */
export const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Shared knobs for tests. */
export const animClock = { now: (): number => performance.now() };

/**
 * Milliseconds since the animation started, refreshed every `stepMs` while `active` (a frame change is never missed:
 * `stepMs` is the shortest frame). Always 0 with reduced motion or when inactive — the first frame is drawn.
 */
export function useAnimMs(active: boolean, stepMs: number): number {
  const [ms, setMs] = useState(0);
  useEffect(() => {
    if (!active || prefersReducedMotion() || !Number.isFinite(stepMs)) return;
    const start = animClock.now();
    const id = setInterval(() => setMs(animClock.now() - start), stepMs);
    return () => clearInterval(id);
  }, [active, stepMs]);
  return active ? ms : 0;
}

/**
 * Calls `draw(ms)` every `stepMs` while `active`, without re-rendering the component: canvas animations redraw
 * themselves, the component renders only when its data changes. `draw` may change between renders (latest is used).
 * With reduced motion nothing runs — the component's own draw at ms 0 stays.
 */
export function useAnimLoop(active: boolean, stepMs: number, draw: (ms: number) => void): void {
  const latest = useRef(draw);
  latest.current = draw;
  useEffect(() => {
    if (!active || prefersReducedMotion() || !Number.isFinite(stepMs)) return;
    const start = animClock.now();
    const id = setInterval(() => latest.current(animClock.now() - start), stepMs);
    return () => clearInterval(id);
  }, [active, stepMs]);
}
