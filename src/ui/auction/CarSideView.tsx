import { useEffect, useRef } from 'preact/hooks';
import { bodyColorOf } from '../../core/lots/color';
import type { Lot } from '../../core/lots/types';
import { carById } from '../../data';
import { t } from '../../i18n';
import { spriteManifest } from '../../scene/assets';
import { carSpriteId, defectMarks } from '../../scene/carSide';
import { drawSprite } from '../../scene/draw';
import { usePalette } from '../../store/themeStore';

/**
 * The car from the side on the auction sheet: a sprite by class, the body recoloured to the lot's colour,
 * defect overlays on their zones. The hidden condition is never drawn — only what the sheet declares.
 */
export function CarSideView({ lot }: { lot: Lot }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const palette = usePalette();
  const id = carSpriteId(carById.get(lot.modelId)?.class ?? '', spriteManifest);
  const rows = spriteManifest.sprites[id]!.rows;
  const [w, h] = [rows[0]!.length, rows.length];
  const color = bodyColorOf(lot);
  const marks = defectMarks(lot.defects, rows, spriteManifest);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    const [y, z, q] = color.shades;
    drawSprite(ctx, id, 0, 0, palette, spriteManifest, { y, z, q });
    for (const m of marks) drawSprite(ctx, m.id, m.x, m.y, palette, spriteManifest);
  }, [id, color, marks.map((m) => `${m.id}${m.x},${m.y}`).join(), palette]);
  return (
    <canvas
      ref={ref}
      class="car-side"
      width={w}
      height={h}
      role="img"
      aria-label={t('auction.sheet.carSide', { color: t(`color.${color.id}`), n: marks.length })}
      data-testid="car-side"
      data-sprite={id}
      data-color={color.id}
      data-marks={marks.map((m) => `${m.code}@${m.zone}`).join(' ')}
    />
  );
}
