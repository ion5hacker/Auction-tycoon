import { useEffect, useRef } from 'preact/hooks';
import { carriers } from '../../data';
import { t } from '../../i18n';
import { mapData, spriteManifest } from '../../scene/assets';
import { usePalette } from '../../store/themeStore';
import { buildMap, MAP_H, MAP_W } from '../../scene/mapLayout';
import { drawMap } from '../../scene/mapDraw';
import { useGame } from '../../store/gameStore';

/** Map of the ports: pure render of the game state onto a 160x128 canvas, scaled by CSS in whole steps. */
export function PortMap() {
  const game = useGame((s) => s.game);
  const ref = useRef<HTMLCanvasElement>(null);
  const palette = usePalette();
  const items = buildMap(game);
  const key = JSON.stringify(items);

  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (ctx) drawMap(ctx, items, palette, spriteManifest, mapData.size);
  }, [key, palette]); // key = content of items: a new array with the same map must not redraw

  return (
    <div class="panel scene-panel map-panel">
      <canvas ref={ref} class="scene map" width={MAP_W} height={MAP_H} role="img" aria-label={t('map.label')} data-testid="map" data-items={items.length} />
      <ul class="legend-row" data-testid="map-legend">
        <li>{t('map.legend')}</li>
        {carriers.filter((c) => !c.own || game.fleet.owned.includes(c.id)).map((c) => (
          <li key={c.id} data-testid={`legend-${c.id}`}>
            <span class="swatch" style={{ background: palette[mapData.carrierColors[c.id] ?? 'snow'] }} />
            {t(c.nameKey)}
          </li>
        ))}
      </ul>
    </div>
  );
}
