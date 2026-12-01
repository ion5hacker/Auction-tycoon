import { useEffect, useRef } from 'preact/hooks';
import { carriers } from '../../data';
import { t } from '../../i18n';
import { mapData, spriteManifest } from '../../scene/assets';
import { usePalette } from '../../store/themeStore';
import { buildMap, MAP_H, MAP_W } from '../../scene/mapLayout';
import { drawMap } from '../../scene/mapDraw';
import { useGame } from '../../store/gameStore';
import { useGameValue } from '../useGameValue';

/** Map of the ports: pure render of the game state onto a 160x128 canvas, scaled by CSS in whole steps. */
export function PortMap() {
  const items = useGameValue(buildMap);
  const fleet = useGame((s) => s.game.fleet.owned);
  const ref = useRef<HTMLCanvasElement>(null);
  const palette = usePalette();

  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (ctx) drawMap(ctx, items, palette, spriteManifest, mapData.size);
  }, [items, palette]); // items keeps its reference while the map is the same: no redraw

  return (
    <div class="panel scene-panel map-panel">
      <canvas ref={ref} class="scene map" width={MAP_W} height={MAP_H} role="img" aria-label={t('map.label')} data-testid="map" data-items={items.length} />
      <ul class="legend-row" data-testid="map-legend">
        <li>{t('map.legend')}</li>
        {carriers.filter((c) => !c.own || fleet.includes(c.id)).map((c) => (
          <li key={c.id} data-testid={`legend-${c.id}`}>
            <span class="swatch" style={{ background: palette[mapData.carrierColors[c.id] ?? 'snow'] }} />
            {t(c.nameKey)}
          </li>
        ))}
      </ul>
    </div>
  );
}
