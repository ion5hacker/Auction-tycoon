import { useEffect, useRef } from 'preact/hooks';
import { characterById } from '../../data';
import { spriteManifest } from '../../scene/assets';
import { usePalette } from '../../store/themeStore';
import { drawScene } from '../../scene/draw';

const SIZE: [number, number] = [32, 32];

/** Sprite of a character's portrait: an explicit one from data (dealers reuse their deal portraits) or `portrait_<id>_<emotion>`. */
export const portraitSpriteId = (characterId: string, emotion: string): string =>
  characterById.get(characterId)?.sprites?.[emotion as 'neutral'] ?? `portrait_${characterId}_${emotion}`;

/** Story character portrait: a 32x32 placeholder sprite (see `portraitSpriteId`), scaled by CSS in whole steps. */
export function CharacterPortrait({ characterId, emotion, label, small = false }: { characterId: string; emotion: string; label: string; small?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const palette = usePalette();
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (ctx) drawScene(ctx, [{ kind: 'sprite', id: portraitSpriteId(characterId, emotion), x: 0, y: 0 }], palette, spriteManifest, SIZE);
  }, [characterId, emotion, palette]);
  return (
    <canvas
      ref={ref}
      class={small ? 'portrait portrait-small' : 'portrait'}
      width={32}
      height={32}
      role="img"
      aria-label={label}
      data-testid={`char-${characterId}`}
      data-emotion={emotion}
    />
  );
}
