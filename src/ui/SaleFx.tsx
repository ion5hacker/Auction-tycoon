import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { t } from '../i18n';
import { formatYen } from '../i18n/format';
import { anims, spriteManifest } from '../scene/assets';
import { drawAnim } from '../scene/draw';
import { onGameStep } from '../store/gameStore';
import { usePalette } from '../store/themeStore';
import { prefersReducedMotion, useAnimMs } from './useAnimMs';

/** How long the celebration stays and how coins scale with profit; tests shorten the timing. */
export const saleFxTiming = { showMs: 1800 };
const COIN_PER_YEN = 200_000;
const MAX_COINS = 8;

/** Coins for a profit: none for a loss, at least 3 for any gain, one more per ¥200k, at most 8. */
export const coinCount = (profit: number): number => (profit <= 0 ? 0 : Math.min(MAX_COINS, Math.max(3, Math.ceil(profit / COIN_PER_YEN))));

/** One spinning coin: the `coin` animation on a 6x6 canvas; CSS drops it (index sets the delay and the column). */
function Coin({ i, ms }: { i: number; ms: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const palette = usePalette();
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 6, 6);
    drawAnim(ctx, { kind: 'anim', anim: 'coin', x: 0, y: 0 }, ms + i * 100, palette, spriteManifest, anims);
  }, [ms, i, palette]);
  return <canvas ref={ref} class="coin" width={6} height={6} style={{ '--i': i }} aria-hidden="true" />;
}

/**
 * A sale the player just made: a "Sold" stamp with the profit, and coins falling when it was a gain.
 * Does not block the screen (pointer-events: none) and goes away on its own. Catch-up ticks do not trigger it.
 */
export function SaleFx() {
  const [fx, setFx] = useState<{ seq: number; profit: number } | null>(null);
  // Subscribe right after render (layout effect): a sale in the first moments after mounting is not missed.
  useLayoutEffect(
    () =>
      onGameStep((events, _before, _after, action) => {
        if (!action?.type.startsWith('sale.')) return;
        const sold = events.find((e) => e.type === 'car.sold');
        if (sold) setFx((f) => ({ seq: (f?.seq ?? 0) + 1, profit: sold.profit }));
      }),
    [],
  );
  useEffect(() => {
    if (!fx) return;
    const id = setTimeout(() => setFx(null), saleFxTiming.showMs);
    return () => clearTimeout(id);
  }, [fx]);
  const coins = fx ? coinCount(fx.profit) : 0;
  const ms = useAnimMs(coins > 0, anims.coin?.frameMs ?? 100);
  if (!fx) return null;
  return (
    <div class={prefersReducedMotion() ? 'sale-fx still' : 'sale-fx'} key={fx.seq} data-testid="sale-fx" data-coins={coins} aria-live="polite">
      <div class={fx.profit >= 0 ? 'stamp' : 'stamp stamp-loss'}>
        <span class="stamp-word">{t('fx.sold')}</span>
        <span class="stamp-sum">{formatYen(fx.profit)}</span>
      </div>
      <div class="coins">
        {Array.from({ length: coins }, (_, i) => (
          <Coin key={i} i={i} ms={ms} />
        ))}
      </div>
    </div>
  );
}
