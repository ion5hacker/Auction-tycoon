import { describe, expect, it } from 'vitest';
import { anims, palette, spriteManifest } from './assets';
import { frameAt, frameIndex, tickMs } from './anim';
import { drawScene, type Painter } from './draw';
import { buildScene } from './layout';
import { createInitialState } from '../core/state';

const a = (o: Partial<{ frames: string[]; frameMs: number; loop: boolean; offsets: [number, number][] }> = {}) => ({ frames: ['a', 'b', 'c'], frameMs: 100, loop: true, ...o });

describe('кадры анимации', () => {
  it('по кругу и до последнего кадра; отрицательное время — первый кадр', () => {
    expect([0, 99, 100, 250, 300].map((ms) => frameIndex(a(), ms))).toEqual([0, 0, 1, 2, 0]);
    expect([0, 250, 10_000].map((ms) => frameIndex(a({ loop: false }), ms))).toEqual([0, 2, 2]);
    expect(frameIndex(a(), -5)).toBe(0);
  });
  it('сдвиг кадра; без сдвигов — 0', () => {
    expect(frameAt(a({ offsets: [[0, 0], [0, 1], [1, 0]] }), 150)).toEqual({ id: 'b', dx: 0, dy: 1 });
    expect(frameAt(a(), 250)).toEqual({ id: 'c', dx: 0, dy: 0 });
  });
  it('шаг таймера — самый короткий кадр', () => {
    expect(tickMs([a({ frameMs: 600 }), a({ frameMs: 100 })])).toBe(100);
    expect(tickMs([])).toBe(Infinity);
  });
  it('все кадры анимаций есть в манифесте спрайтов; сдвиги — по одному на кадр', () => {
    for (const [id, anim] of Object.entries(anims)) {
      for (const f of anim.frames) expect(spriteManifest.sprites[f], `${id}: ${f}`).toBeDefined();
      if (anim.offsets) expect(anim.offsets).toHaveLength(anim.frames.length);
    }
    for (const id of ['neon_sign', 'ship_bob', 'waves', 'coin', 'spark']) expect(anims[id], id).toBeDefined();
    // Кадры одной анимации одного размера: иначе картинка «прыгает» на холсте.
    for (const [id, anim] of Object.entries(anims)) {
      const sizes = new Set(anim.frames.map((f) => `${spriteManifest.sprites[f]!.rows[0]!.length}x${spriteManifest.sprites[f]!.rows.length}`));
      expect(sizes.size, id).toBe(1);
    }
  });
});

describe('неон в офисе', () => {
  const record = () => {
    const calls: string[] = [];
    const p: Painter = { fillStyle: '', fillRect: (x, y) => calls.push(`${String(p.fillStyle)} ${x},${y}`), clearRect: () => {} };
    return { p, calls };
  };
  it('вывеска есть в сцене и мигает: в погасшем кадре нет неонового цвета на её месте', () => {
    const items = buildScene(createInitialState('neon', 0));
    const sign = items.find((i) => i.kind === 'anim' && i.anim === 'neon_sign')!;
    expect(sign).toBeDefined();
    const neon = anims.neon_sign!;
    const offAt = neon.frames.indexOf('neon_sign_off') * neon.frameMs;
    const lit = (ms: number) => {
      const r = record();
      drawScene(r.p, [sign], palette, spriteManifest, [160, 96], ms, anims);
      return r.calls.filter((c) => c.startsWith(palette.neon!)).length;
    };
    expect(lit(0)).toBeGreaterThan(10);
    expect(lit(offAt)).toBe(0);
  });
});
