import paletteRaw from '../assets/palette.json';
import spritesRaw from '../assets/sprites.json';
import sceneRaw from '../assets/scene.json';
import { paletteSchema, sceneSchema, spritesSchema } from '../schemas/scene';

/** Ассеты парсятся через zod при загрузке: битый манифест падает сразу и виден в тестах. */
export const palette = paletteSchema.parse(paletteRaw);
export const spriteManifest = spritesSchema.parse(spritesRaw);
export const sceneData = sceneSchema.parse(sceneRaw);
