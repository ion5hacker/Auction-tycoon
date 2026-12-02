import { useEffect, useRef } from 'preact/hooks';
import { t } from '../../i18n';
import { spriteManifest } from '../../scene/assets';
import { drawSprite } from '../../scene/draw';
import { usePalette } from '../../store/themeStore';

/** Pixel banner of the hall (`hall_<id>` sprite, 160x64, scaled by CSS in whole steps). Nothing if the hall has no art. */
export function HallBanner({ hallId, name }: { hallId: string; name: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const palette = usePalette();
  const id = `hall_${hallId}`;
  const sprite = spriteManifest.sprites[id];
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx || !sprite) return;
    ctx.clearRect(0, 0, sprite.rows[0]!.length, sprite.rows.length);
    drawSprite(ctx, id, 0, 0, palette, spriteManifest);
  }, [id, palette]);
  if (!sprite) return null;
  return (
    <canvas
      ref={ref}
      class="hall-banner"
      width={sprite.rows[0]!.length}
      height={sprite.rows.length}
      role="img"
      aria-label={t('auction.banner', { hall: name })}
      data-testid={`hall-banner-${hallId}`}
    />
  );
}
