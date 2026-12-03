import { z } from 'zod';

/** Палитра игры: имя → hex. Единственный источник цветов канваса; CSS-переменные должны совпадать (тест). */
export const paletteSchema = z.record(z.string(), z.string().regex(/^#[0-9a-f]{6}$/));
export type Palette = z.infer<typeof paletteSchema>;

/** Темы оформления: у каждой своя палитра с одними и теми же именами цветов (CSS `--c-*` и канвас). Первая — по умолчанию. */
export const THEMES = ['evening', 'paper', 'neon'] as const;
export type Theme = (typeof THEMES)[number];
export const themesSchema = z
  .object({ evening: paletteSchema, paper: paletteSchema, neon: paletteSchema })
  .refine((t) => THEMES.every((n) => Object.keys(t[n]).sort().join() === Object.keys(t.evening).sort().join()), { message: 'у всех тем одинаковые имена цветов' });

const spriteSchema = z.object({ rows: z.array(z.string().min(1)).min(1) });

/**
 * Манифест спрайтов пиксельными строками. `palette` — символ → имя цвета темы (заглушки, элементы интерфейса: перекрашиваются
 * с темой) или `#rrggbb` (арт на палитре Endesga 32 из scripts/art: в любой теме тот же). '.' — прозрачность. Все строки спрайта одной длины.
 */
export const spritesSchema = z
  .object({
    palette: z.record(z.string().length(1), z.union([z.string().regex(/^[a-z]+$/), z.string().regex(/^#[0-9a-f]{6}$/)])),
    sprites: z.record(z.string(), spriteSchema),
  })
  .superRefine((m, ctx) => {
    for (const [id, s] of Object.entries(m.sprites)) {
      const w = s.rows[0]!.length;
      if (!s.rows.every((r) => r.length === w)) ctx.addIssue({ code: 'custom', message: `sprite ${id}: rows of different width` });
      for (const c of s.rows.join('')) {
        if (c !== '.' && !(c in m.palette)) ctx.addIssue({ code: 'custom', message: `sprite ${id}: unknown char "${c}"` });
      }
    }
  });
export type SpriteManifest = z.infer<typeof spritesSchema>;

const rectSchema = z.object({ x: z.number().int(), y: z.number().int(), w: z.number().int().positive(), h: z.number().int().positive(), color: z.string() });
export type SceneRect = z.infer<typeof rectSchema>;

/** Сцена офиса: размер и фоны по id уровня офиса (offices.json). */
export const sceneSchema = z.object({
  size: z.tuple([z.number().int().positive(), z.number().int().positive()]),
  backgrounds: z.record(z.string(), z.array(rectSchema).min(1)),
  /**
   * Машина сбоку в листе лота: где на спрайте зона кузова — доли ширины и высоты машины (0 — перед/верх, 1 — зад/низ).
   * Правый борт сбоку слева не виден: его зоны совпадают с левыми.
   */
  carZones: z.record(z.string(), z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)])),
  /**
   * Нарисованный фон офиса по id уровня: спрайт вместо прямоугольников `backgrounds`, линия пола (на неё встают мебель
   * и ряд столов) и место неоновой вывески на стене. Нет записи или спрайта — прямоугольники и пол на y=40.
   */
  backdrops: z.record(z.string(), z.object({ sprite: z.string(), floorY: z.number().int().min(1), neon: z.tuple([z.number().int(), z.number().int()]) })).default({}),
});

const pointSchema = z.tuple([z.number(), z.number()]);

/**
 * Карта портов: размер холста, «мир» в километрах (та же система координат, что у залов, портов и стран),
 * контуры суши многоугольниками (`scripts/map/coast.mjs` из Natural Earth), морские точки пути, цвета (имена палитры) и цвет судов каждого перевозчика.
 */
export const mapSchema = z.object({
  size: z.tuple([z.number().int().positive(), z.number().int().positive()]),
  world: z.object({ minX: z.number(), maxX: z.number(), minY: z.number(), maxY: z.number() }),
  colors: z.object({ sea: z.string(), land: z.string(), coast: z.string(), route: z.string(), port: z.string(), hall: z.string(), country: z.string() }),
  carrierColors: z.record(z.string(), z.string()),
  land: z.array(z.array(pointSchema).min(3)).min(1),
  /** Морские точки пути (проливы, мысы): суда идут от порта к стране по кратчайшей ломаной через них, не по суше. */
  waypoints: z.array(pointSchema),
});

/**
 * Покадровые анимации (src/assets/anims.json): кадр — id спрайта, `frameMs` — длительность кадра, `loop` — по кругу
 * (иначе останавливается на последнем). `offsets` — сдвиг спрайта на кадре (качка судна); длина — как у `frames`.
 */
export const animSchema = z
  .object({
    frames: z.array(z.string().min(1)).min(1),
    frameMs: z.number().int().positive(),
    loop: z.boolean(),
    offsets: z.array(z.tuple([z.number().int(), z.number().int()])).optional(),
  })
  .refine((a) => !a.offsets || a.offsets.length === a.frames.length, { message: 'offsets — по одному на кадр' });
export const animsSchema = z.record(z.string(), animSchema);
export type Anim = z.infer<typeof animSchema>;

/**
 * Пиксельные рамки интерфейса (src/assets/frames.json): квадрат пикселей для CSS border-image. `slice` — ширина угла
 * в пикселях рамки (CSS рисует её ×2: шаг пикселя `--px`), `colors` — символ → имя цвета палитры, свой набор в каждой
 * теме; '.' — прозрачно (видно фон элемента). `text` — цвета текста на заливке `f` (проверка контраста).
 */
export const frameSchema = z
  .object({
    slice: z.number().int().positive(),
    rows: z.array(z.string().min(1)).min(3),
    text: z.array(z.string()),
    colors: z.object({ evening: z.record(z.string().length(1), z.string()), paper: z.record(z.string().length(1), z.string()), neon: z.record(z.string().length(1), z.string()) }),
  })
  .superRefine((f, ctx) => {
    const n = f.rows.length;
    if (!f.rows.every((r) => r.length === n)) ctx.addIssue({ code: 'custom', message: 'рамка — квадрат' });
    if (f.slice * 2 >= n) ctx.addIssue({ code: 'custom', message: 'углы меньше половины рамки' });
    for (const theme of THEMES) {
      for (const c of f.rows.join('')) if (c !== '.' && !(c in f.colors[theme])) ctx.addIssue({ code: 'custom', message: `${theme}: нет цвета для "${c}"` });
    }
  });
export const framesSchema = z.record(z.string(), frameSchema);
export type Frame = z.infer<typeof frameSchema>;
