import { useEffect, useRef } from 'preact/hooks';
import { spriteManifest } from '../../scene/assets';
import { usePalette } from '../../store/themeStore';
import { drawScene } from '../../scene/draw';

const SIZE: [number, number] = [32, 32];

/** Dealer portrait: a 32x32 placeholder sprite drawn on a canvas and shown at exactly x2. */
export function Portrait({ dealerId, label }: { dealerId: string; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const palette = usePalette();
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (ctx) drawScene(ctx, [{ kind: 'sprite', id: `portrait_${dealerId}`, x: 0, y: 0 }], palette, spriteManifest, SIZE);
  }, [dealerId, palette]);
  return <canvas ref={ref} class="portrait" width={32} height={32} role="img" aria-label={label} data-testid={`portrait-${dealerId}`} />;
}
