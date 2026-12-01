import { useEffect, useMemo, useRef } from 'preact/hooks';
import type { SceneItem } from '../../scene/layout';
import { t } from '../../i18n';
import { sceneData, spriteManifest } from '../../scene/assets';
import { usePalette } from '../../store/themeStore';
import { drawScene } from '../../scene/draw';
import { buildScene, SCENE_H, SCENE_W } from '../../scene/layout';
import { useGame } from '../../store/gameStore';

/** Pixel scene of the office: pure render of the game state onto a 160x96 canvas, scaled by CSS in whole steps. */
export function OfficeScene() {
  // Subscribe to the scene itself (a string), not to the whole game: auction ticks do not redraw the office.
  const key = useGame((s) => JSON.stringify(buildScene(s.game)));
  const items = useMemo(() => JSON.parse(key) as SceneItem[], [key]);
  const ref = useRef<HTMLCanvasElement>(null);
  const palette = usePalette();

  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (ctx) drawScene(ctx, items, palette, spriteManifest, sceneData.size);
  }, [items, palette]); // items is memoized on the scene key: redraw only when the scene really changes

  return (
    <div class="panel scene-panel">
      <canvas ref={ref} class="scene" width={SCENE_W} height={SCENE_H} role="img" aria-label={t('scene.label')} data-testid="scene" data-items={items.length} />
    </div>
  );
}
