import { z } from 'zod';
import { i18nKeySchema, idSchema, requiresSchema } from './common';

/** Эмоции портретов. Портрет персонажа — спрайт `portrait_<персонаж>_<эмоция>`. */
export const EMOTIONS = ['neutral', 'happy', 'stern', 'sad', 'surprised'] as const;
export const emotionSchema = z.enum(EMOTIONS);

/**
 * Персонаж сюжета: имя (ключ) и эмоции, для которых есть портреты. Портрет — спрайт `portrait_<id>_<эмоция>`,
 * либо явный из `sprites` (дилеры говорят своими портретами из сделок).
 */
export const characterSchema = z.object({
  id: idSchema,
  nameKey: i18nKeySchema,
  emotions: z.array(emotionSchema).min(1),
  sprites: z.partialRecord(emotionSchema, z.string()).optional(),
});
export const charactersSchema = z.array(characterSchema).min(1);

/** События систем, на которые может откликнуться сцена (типы из core/events.ts; сверяет тест). */
export const STORY_EVENTS = [
  'lot.won', 'lot.closed', 'ship.sent', 'ship.arrived', 'ship.insured', 'ship.seized', 'fraud.found', 'ship.damaged', 'car.sold', 'order.done', 'loan.taken', 'branch.opened',
  'fleet.bought', 'warehouse.bought', 'tender.placed', 'world.started', 'hall.joined', 'rank.up', 'staff.hired', 'staff.tired', 'office.changed',
  'rival.beaten', 'car.kept', 'achievement.unlocked', 'legacy.completed', 'car.repaired', 'contract.accepted',
] as const;

/** Проверки события, которых нет в `requires` и `match`: продажа в плюс / в минус / не в рублях. */
export const STORY_EVENT_WHEN = ['profitPositive', 'profitNegative', 'foreignCurrency'] as const;
/** Проверки состояния для триггера `state` (смотрятся на каждом тике). */
export const STORY_STATE_WHEN = ['accreditationSuspended', 'marketSaturated', 'rivalsHunting'] as const;
/**
 * Намёки открыток (триггер `postcard`): открытка о механике, которой игрок не пользуется, приходит первой, пока это так.
 * Без `when` — просто открытка (рыбалка, Кумагаи), в порядке данных.
 */
export const STORY_POSTCARD_WHEN = ['noBranches', 'noWarehouses', 'noFleet', 'collectionIncomplete', 'classicsUntouched'] as const;
export type PostcardWhen = (typeof STORY_POSTCARD_WHEN)[number];
export const STORY_WHEN = [...STORY_EVENT_WHEN, ...STORY_STATE_WHEN, ...STORY_POSTCARD_WHEN] as const;
/** Подсказки из интерфейса: то, что видит игрок, но не меняет состояние (например, замечания без переводчика). */
export const STORY_CUES = ['remarks_untranslated'] as const;
export type StoryCue = (typeof STORY_CUES)[number];

/**
 * Когда сцена встаёт в очередь: `start` — новая игра; `tutorial:<id шага>` — шаг обучения стал текущим;
 * `state` — на тике выполнилась проверка `when`; `cue:<имя>` — подсказка из интерфейса; иначе — тип события системы.
 * `requires` — обычное условие из данных; `match` — поля события должны совпасть (`{ "rank": 3 }`, `{ "dealerId": "dealer_mike" }`);
 * `when` — именованная проверка события или состояния.
 */
export const storyTriggerSchema = z
  .object({
    on: z.union([
      z.literal('start'),
      z.literal('state'),
      z.literal('postcard'),
      z.string().regex(/^tutorial:[a-z][a-z0-9_]*$/),
      z.templateLiteral(['cue:', z.enum(STORY_CUES)]),
      z.enum(STORY_EVENTS),
    ]),
    requires: requiresSchema.optional(),
    match: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
    when: z.enum(STORY_WHEN).optional(),
  })
  .refine(
    (t) =>
      t.on === 'state'
        ? (STORY_STATE_WHEN as readonly (string | undefined)[]).includes(t.when)
        : t.on === 'postcard'
          ? t.when === undefined || (STORY_POSTCARD_WHEN as readonly string[]).includes(t.when)
          : t.when === undefined || (STORY_EVENT_WHEN as readonly string[]).includes(t.when),
    { message: 'триггер state требует проверку состояния в when; postcard — только намёк открытки; остальные — только проверку события' },
  );

export const storyLineSchema = z.object({ speaker: idSchema, emotion: emotionSchema, textKey: i18nKeySchema });

/**
 * Катсцена — короткая анимация на пару секунд вместо реплик: `office` — первый переезд в офис (id из offices.json),
 * `hire` — первый найм роли (id из staff.json).
 */
export const cutsceneSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('office'), office: idSchema }),
  z.object({ kind: z.literal('hire'), role: idSchema }),
]);
export type Cutscene = z.infer<typeof cutsceneSchema>;

/** Сцена: играет один раз; в очереди сцены идут по убыванию `priority`. Реплики обязательны, если это не катсцена. */
export const sceneSchema = z
  .object({
    id: idSchema,
    trigger: storyTriggerSchema,
    priority: z.number().int(),
    lines: z.array(storyLineSchema).max(8),
    cutscene: cutsceneSchema.optional(),
  })
  .refine((s) => s.lines.length > 0 || s.cutscene !== undefined, { message: 'у сцены без катсцены нужна хотя бы одна реплика' });
export const storySchema = z.array(sceneSchema).min(1);
export type StoryScene = z.infer<typeof sceneSchema>;

/**
 * Сюжет в сейве: сыгранные сцены и очередь на показ (v30); день последней открытки Гэна (v47) — null, пока финал
 * не сыгран (после него отсчёт начинается с ближайшего тика).
 */
export const storyStateSchema = z.object({ seen: z.array(z.string()), queue: z.array(z.string()), postcardDay: z.number().int().nullable() });
export type StoryState = z.infer<typeof storyStateSchema>;
