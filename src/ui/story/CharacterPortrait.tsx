import { useEffect, useRef } from 'preact/hooks';
import { palette, spriteManifest } from '../../scene/assets';
import { drawScene } from '../../scene/draw';

const SIZE: [number, number] = [32, 32];

/** Story character portrait: a 32x32 placeholder sprite `portrait_<character>_<emotion>`, scaled by CSS in whole steps. */
export function CharacterPortrait({ characterId, emotion, label, small = false }: { characterId: string; emotion: string; label: string; small?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (ctx) drawScene(ctx, [{ kind: 'sprite', id: `portrait_${characterId}_${emotion}`, x: 0, y: 0 }], palette, spriteManifest, SIZE);
  }, [characterId, emotion]);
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
