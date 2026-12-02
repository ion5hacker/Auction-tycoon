import { useEffect, useRef } from 'preact/hooks';
import { t } from '../../i18n';
import { anims, sceneData, spriteManifest } from '../../scene/assets';
import { tickMs } from '../../scene/anim';
import { useAnimLoop } from '../useAnimMs';
import { usePalette } from '../../store/themeStore';
import { drawScene } from '../../scene/draw';
import { buildScene, SCENE_H, SCENE_W } from '../../scene/layout';
import { useGameValue } from '../useGameValue';

/** Pixel scene of the office: pure render of the game state onto a 160x96 canvas, scaled by CSS in whole steps. */
export function OfficeScene() {
  // Subscribe to the scene itself, not to the whole game: auction ticks do not redraw the office.
  const items = useGameValue(buildScene);
  const ref = useRef<HTMLCanvasElement>(null);
  const palette = usePalette();
  const animated = items.flatMap((it) => (it.kind === 'anim' && anims[it.anim] ? [anims[it.anim]!] : []));
  const draw = (ms: number) => {
    const ctx = ref.current?.getContext('2d');
    if (ctx) drawScene(ctx, items, palette, spriteManifest, sceneData.size, ms, anims);
  };
  useEffect(() => draw(0), [items, palette]); // items keeps its reference while the scene is the same: redraw only on a real change
  useAnimLoop(animated.length > 0, tickMs(animated), draw); // the neon blinks on the canvas, the component does not re-render

  return (
    <div class="panel scene-panel">
      <canvas ref={ref} class="scene" width={SCENE_W} height={SCENE_H} role="img" aria-label={t('scene.label')} data-testid="scene" data-items={items.length} />
    </div>
  );
}
