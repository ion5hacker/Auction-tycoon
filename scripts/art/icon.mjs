// Иконка приложения (D3): пиксельный арт 32×32 на палитре арта (символы — ART из lib.mjs), нарисован вручную.
// Молоток аукциониста бьёт над спортивной машиной на ночном небе с луной. `npm run art:icon` пишет все размеры PWA
// в public/icons — только целым масштабом (nearest neighbour); поля у maskable и apple-touch — продолжение краёв арта.
import { ART, blank, writePng } from './lib.mjs';

export const ICON = [
  'PPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPP',
  'PPPPPPPPPPPPPPPPPPPPJPPPPP334PLP',
  'PPPJJBBBPPPPPKPPPPPPPPPP33555PPP',
  'PPJBBBBBPPPPPPPPPPPPPP3355PPPPPP',
  'PPBBBBBBBPPPPPPPPPPP3355PPPPPPPP',
  'PPBBBBBBAPPPPPPPPP3355PPPPPPPPPP',
  'PPPBBBBAPP66666666666666PPPPPPPP',
  'PPPBBBABP6KKB33333333BKK6PPPPPPP',
  'OPOPOPOPO6LLA44444444ALL6POPOPOP',
  'POPOPOPOP6LLA44444444ALL6OPOPOKO',
  'OOOOOOOOO6MM9555555559MM6OOOOOOO',
  'OOOOOOOOOO66666666666666OOOOOOOO',
  'OLOOOOOOOOOOJOOOOOOOOOOOOOOOOOOO',
  'OOOOOOOOOOOOAOOOBOOOAOOOLOOOOOOO',
  'OOOOOOOOOOOOOBOOJOOBOOOOOOOOOOOO',
  'OOOOOOOOOOAOOOOOOOOOOOAOOOOOOOOO',
  'OOOOOOOOOOOOO77777777OOOOOOOOOOO',
  'ONONONONONO7IIIIK8IIII7NONONONON',
  'NONONONO77788888888888887ONONONO',
  'NNNNN68888888888888888888866NNNN',
  'NNNN888888888888888888888888ANNN',
  'NNN8J8888888888888888888888887NN',
  'NNN88888888888888888888888887NNN',
  'NNN7777PPP77777777777777PPP777NN',
  'NNNNNNNPLLPNNNNNNNNNNNNNPLLPNNNN',
  'NNNNNNNPPPPNNNNNNNNNNNNNPPPPNNNN',
  'MMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMM',
  'PPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPP',
  'PPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPP',
  'PLLLPPPLLLPPPLLLPPPLLLPPPLLLPPPL',
  'PPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPP',
  'PPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPP',
];

const OUT = new URL('../../public/icons/', import.meta.url).pathname;
const N = ICON.length;
const rgb = (ch) => [1, 3, 5].map((i) => parseInt(ART[ch].slice(i, i + 2), 16));

/**
 * Картинка `size`×`size`: арт масштабом `scale` по центру; клетки вокруг — цвет ближайшей клетки края (небо и дорога
 * продолжаются, рамки нет).
 */
function render(size, scale) {
  const png = blank(size, size);
  const off = Math.floor((size - N * scale) / 2);
  const clamp = (v) => Math.min(N - 1, Math.max(0, v));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const ch = ICON[clamp(Math.floor((y - off) / scale))][clamp(Math.floor((x - off) / scale))];
      png.data.set([...rgb(ch), 255], (y * size + x) * 4);
    }
  }
  return png;
}

/** Файлы и масштабы: у maskable арт в безопасном круге (радиус 40%: полудиагональ 32×9/√2 ≈ 204 < 205). */
export const SIZES = [
  { file: 'icon-192.png', size: 192, scale: 6 },
  { file: 'icon-512.png', size: 512, scale: 16 },
  { file: 'icon-maskable-512.png', size: 512, scale: 9 },
  { file: 'apple-touch-icon.png', size: 180, scale: 5 },
];

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const s of SIZES) {
    writePng(`${OUT}${s.file}`, render(s.size, s.scale));
    console.log(`${s.file}: ${s.size}×${s.size}, арт ×${s.scale}`);
  }
}
