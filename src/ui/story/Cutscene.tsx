import { useEffect, useRef } from 'preact/hooks';
import { buildScene, SCENE_H, SCENE_W } from '../../scene/layout';
import { anims, sceneData, spriteManifest } from '../../scene/assets';
import { color, drawScene, drawSprite } from '../../scene/draw';
import { offices, staffRoleById } from '../../data';
import type { Cutscene } from '../../schemas/story';
import { t } from '../../i18n';
import { useGame } from '../../store/gameStore';
import { usePalette } from '../../store/themeStore';
import { prefersReducedMotion, useAnimLoop } from '../useAnimMs';

/** How long a cutscene plays before it closes itself; tests shorten it. */
export const cutsceneTiming = { ms: 2600 };

/** Bayer 4×4: the order in which pixels light up, so darkness lifts in an even pixel grain. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Lights come on over this long, then the neon blinks. */
const LIGHTS_MS = 1100;

/** Darkness left at `ms`: 1 — black, 0 — lit; steps of 1/16 so it looks like old hardware, not a smooth fade. */
export const darknessAt = (ms: number): number => Math.max(0, 1 - Math.floor((ms / LIGHTS_MS) * 16) / 16);

/** The new office: its scene with the player's staff, lights coming on in a pixel grain, then the neon blinking. */
function OfficeCut({ officeId }: { officeId: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const palette = usePalette();
  const game = useGame((s) => s.game);
  const level = offices.find((o) => o.id === officeId)?.level ?? game.office.level;
  const items = buildScene({ ...game, office: { ...game.office, level } });
  const draw = (ms: number) => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    drawScene(ctx, items, palette, spriteManifest, sceneData.size, ms, anims);
    const dark = darknessAt(ms);
    if (dark <= 0) return;
    ctx.fillStyle = color(palette, 'ink');
    for (let y = 0; y < SCENE_H; y++) for (let x = 0; x < SCENE_W; x++) if (BAYER[(y % 4) * 4 + (x % 4)]! / 16 < dark) ctx.fillRect(x, y, 1, 1);
  };
  const still = prefersReducedMotion();
  useEffect(() => draw(still ? LIGHTS_MS : 0), [palette]);
  useAnimLoop(!still, 60, draw);
  const name = t(offices.find((o) => o.id === officeId)?.nameKey ?? officeId);
  return (
    <>
      <canvas ref={ref} class="cut-scene" width={SCENE_W} height={SCENE_H} role="img" aria-label={name} />
      <span class="cut-title">{t('cut.office')}</span>
      <span class="cut-name">{name}</span>
    </>
  );
}

/** A new employee: their portrait card slides in and gets a "Hired!" stamp. */
function HireCut({ roleId }: { roleId: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const palette = usePalette();
  const id = `portrait_role_${roleId}` in spriteManifest.sprites ? `portrait_role_${roleId}` : `worker_${roleId}`;
  const rows = spriteManifest.sprites[id]?.rows ?? ['.'];
  const [w, h] = [rows[0]!.length, rows.length];
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    drawSprite(ctx, id, 0, 0, palette, spriteManifest);
  }, [id, palette]);
  const role = staffRoleById.get(roleId);
  const name = role ? t(role.nameKey) : roleId;
  return (
    <div class="cut-card">
      <canvas ref={ref} class="cut-portrait" width={w} height={h} style={{ width: `${(96 / h) * w}px`, height: '96px' }} role="img" aria-label={name} />
      <span class="cut-title">{t('cut.hire')}</span>
      <span class="cut-name">{name}</span>
      <span class="cut-stamp" aria-hidden="true">{t('cut.hired')}</span>
    </div>
  );
}

/**
 * A short cutscene (a couple of seconds) in place of dialogue: the first move into an office or the first hire of a role.
 * Closes itself; a tap skips it. With reduced motion the last frame is shown still.
 */
export function CutsceneView({ id, cutscene }: { id: string; cutscene: Cutscene }) {
  const close = useGame((s) => s.closeScene);
  useEffect(() => {
    const timer = setTimeout(() => close(id), cutsceneTiming.ms);
    return () => clearTimeout(timer);
  }, [id]);
  return (
    <section class={prefersReducedMotion() ? 'cutscene still' : 'cutscene'} data-testid="cutscene" data-scene={id} data-kind={cutscene.kind} aria-live="polite">
      <button class="cut-body" data-testid="cutscene-skip" onClick={() => close(id)} aria-label={t('story.skip')}>
        {cutscene.kind === 'office' ? <OfficeCut officeId={cutscene.office} /> : <HireCut roleId={cutscene.role} />}
      </button>
    </section>
  );
}
