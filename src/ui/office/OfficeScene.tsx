import { useEffect, useRef } from 'preact/hooks';
import { t } from '../../i18n';
import { palette, sceneData, spriteManifest } from '../../scene/assets';
import { drawScene } from '../../scene/draw';
import { buildScene, SCENE_H, SCENE_W } from '../../scene/layout';
import { useGame } from '../../store/gameStore';

/** Pixel scene of the office: pure render of the game state onto a 160x96 canvas, scaled by CSS in whole steps. */
export function OfficeScene() {
  const game = useGame((s) => s.game);
  const ref = useRef<HTMLCanvasElement>(null);
  const items = buildScene(game);
  const key = JSON.stringify(items);

  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (ctx) drawScene(ctx, items, palette, spriteManifest, sceneData.size);
  }, [key]);

  return (
    <div class="panel scene-panel">
      <canvas ref={ref} class="scene" width={SCENE_W} height={SCENE_H} role="img" aria-label={t('scene.label')} data-testid="scene" data-items={items.length} />
    </div>
  );
}
