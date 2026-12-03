import paletteRaw from '../assets/palette.json';
import spritesRaw from '../assets/sprites.json';
import sceneRaw from '../assets/scene.json';
import mapRaw from '../assets/map.json';
import animsRaw from '../assets/anims.json';
import framesRaw from '../assets/frames.json';
import { withWalkFrames } from './walk';
import { animsSchema, framesSchema, mapSchema, sceneSchema, spritesSchema, themesSchema, type Palette, type Theme } from '../schemas/scene';

/** Ассеты парсятся через zod при загрузке: битый манифест падает сразу и виден в тестах. */
export const palettes = themesSchema.parse(paletteRaw);
/** Палитра темы по умолчанию («Вечерняя Япония»). */
export const palette: Palette = palettes.evening;
export const paletteFor = (theme: Theme): Palette => palettes[theme];
/** Манифест с кадрами ходьбы фигурок, нарисованными кодом (`walk.ts`). */
export const spriteManifest = withWalkFrames(spritesSchema.parse(spritesRaw));
export const sceneData = sceneSchema.parse(sceneRaw);
export const mapData = mapSchema.parse(mapRaw);
export const anims = animsSchema.parse(animsRaw);
/** Пиксельные рамки интерфейса (панель, карточка, диалог сюжета, кнопка): цвета — по теме. */
export const frames = framesSchema.parse(framesRaw);
