import { useEffect, useRef } from 'preact/hooks';
import { carriers, countryById } from '../../data';
import { t } from '../../i18n';
import { anims, mapData, spriteManifest } from '../../scene/assets';
import { tickMs } from '../../scene/anim';
import { useAnimLoop } from '../useAnimMs';
import { usePalette } from '../../store/themeStore';
import { buildMap, MAP_H, MAP_W, routeLabels, type Compass } from '../../scene/mapLayout';
import { drawMap } from '../../scene/mapDraw';
import { useGame } from '../../store/gameStore';
import { useGameValue } from '../useGameValue';

const ARROWS: Record<Compass, string> = { n: '\u2191', ne: '\u2197', e: '\u2192', se: '\u2198', s: '\u2193', sw: '\u2199', w: '\u2190', nw: '\u2196' };
const LABELS = routeLabels();
const SCALE = 2; // the canvas is shown at exactly x2 (see .map in garage.css)

/** Where a route label sits: next to its markers at the map edge, pushed inward so it never leaves the canvas. */
function labelStyle(dir: Compass, x: number, y: number): Record<string, string> {
  const style: Record<string, string> = {};
  if (dir.endsWith('w')) style.left = `${x * SCALE + 8}px`;
  else if (dir.endsWith('e')) style.right = `${(MAP_W - x) * SCALE + 8}px`;
  else style.left = `${x * SCALE}px`;
  if (dir.startsWith('s')) style.bottom = `${(MAP_H - y) * SCALE + 4}px`;
  else if (dir.startsWith('n')) style.top = `${y * SCALE}px`;
  else style.top = `${y * SCALE - 6}px`;
  return style;
}

/** Map of the ports: pure render of the game state onto a 160x176 canvas (real outline of Japan), scaled by CSS in whole steps. */
export function PortMap() {
  const items = useGameValue(buildMap);
  const fleet = useGame((s) => s.game.fleet.owned);
  const ref = useRef<HTMLCanvasElement>(null);
  const palette = usePalette();
  const animated = items.flatMap((it) => (it.kind === 'anim' && anims[it.anim] ? [anims[it.anim]!] : []));
  const draw = (ms: number) => {
    const ctx = ref.current?.getContext('2d');
    if (ctx) drawMap(ctx, items, palette, spriteManifest, mapData.size, ms, anims);
  };
  useEffect(() => draw(0), [items, palette]); // items keeps its reference while the map is the same: no redraw
  useAnimLoop(animated.length > 0, tickMs(animated), draw); // ships bob on the canvas, the component does not re-render

  return (
    <div class="panel scene-panel map-panel">
      <div class="map-wrap">
        <canvas ref={ref} class="scene map" width={MAP_W} height={MAP_H} role="img" aria-label={t('map.label')} data-testid="map" data-items={items.length} />
        {LABELS.map((l) => (
          <p key={l.dir} class="map-dir" data-dir={l.dir} data-testid={`map-dir-${l.dir}`} style={labelStyle(l.dir, l.x, l.y)}>
            {l.countryIds.map((id, i) => (
              <span key={id}>{i === 0 ? `${ARROWS[l.dir]} ` : ''}{t(countryById.get(id)!.nameKey)}</span>
            ))}
          </p>
        ))}
      </div>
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
