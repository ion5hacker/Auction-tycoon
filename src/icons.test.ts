import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';

/** pngjs без типов: нужен только синхронный разбор (он же в scripts/art). */
interface Png { width: number; height: number; data: Buffer }
const { PNG } = createRequire(import.meta.url)('pngjs') as { PNG: { sync: { read(buf: Buffer): Png } } };

const root = join(__dirname, '..');
const read = (f: string) => readFileSync(join(root, f), 'utf8');
const png = (src: string) => PNG.sync.read(readFileSync(join(root, 'public', src)));

/** Иконки из манифеста (vite.config.ts) и apple-touch из index.html: путь, размер, назначение. */
const manifestIcons = [...read('vite.config.ts').matchAll(/\{ src: '([^']+)', sizes: '(\d+)x\d+'[^}]*\}/g)].map((m) => ({
  src: m[1]!, size: Number(m[2]), purpose: /purpose: '(\w+)'/.exec(m[0])?.[1] ?? 'any',
}));
const apple = /<link rel="apple-touch-icon" sizes="(\d+)x\d+" href="([^"]+)"/.exec(read('index.html'));

/** Картинка — арт, увеличенный целым числом раз: каждый блок `scale`×`scale` (от смещения `off`) одного цвета. */
function integerScale(img: Png, art: number, scale: number): boolean {
  const off = Math.floor((img.width - art * scale) / 2);
  const at = (x: number, y: number) => img.data.readUInt32BE((y * img.width + x) * 4);
  for (let by = 0; by < art; by++) {
    for (let bx = 0; bx < art; bx++) {
      const c = at(off + bx * scale, off + by * scale);
      for (let y = 0; y < scale; y++) for (let x = 0; x < scale; x++) if (at(off + bx * scale + x, off + by * scale + y) !== c) return false;
    }
  }
  return true;
}

describe('иконка приложения', () => {
  it('манифест: 192 и 512 для любых, отдельная maskable 512; apple-touch 180', () => {
    expect(manifestIcons.map((i) => `${i.size} ${i.purpose}`).sort()).toEqual(['192 any', '512 any', '512 maskable']);
    expect(new Set(manifestIcons.map((i) => i.src)).size).toBe(3);
    expect(apple?.[1]).toBe('180');
  });

  it('файлы есть, размер как объявлен, непрозрачные, арт 32×32 целым масштабом', () => {
    const scaleOf: Record<string, number> = { '192 any': 6, '512 any': 16, '512 maskable': 9, '180 apple-touch': 5 };
    for (const i of [...manifestIcons, { src: apple![2]!, size: Number(apple![1]), purpose: 'apple-touch' }]) {
      const img = png(i.src);
      expect([img.width, img.height], i.src).toEqual([i.size, i.size]);
      for (let p = 3; p < img.data.length; p += 4) if (img.data[p] !== 255) throw new Error(`${i.src}: прозрачный пиксель`);
      expect(integerScale(img, 32, scaleOf[`${i.size} ${i.purpose}`]!), i.src).toBe(true);
    }
  });

  it('maskable: арт внутри безопасного круга (радиус 40% стороны)', () => {
    const half = (32 * 9) / 2;
    expect(Math.hypot(half, half)).toBeLessThanOrEqual(0.4 * 512);
  });
});
