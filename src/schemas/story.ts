import { z } from 'zod';
import { i18nKeySchema, idSchema, requiresSchema } from './common';

/** Эмоции портретов. Портрет персонажа — спрайт `portrait_<персонаж>_<эмоция>`. */
export const EMOTIONS = ['neutral', 'happy', 'stern', 'sad', 'surprised'] as const;
export const emotionSchema = z.enum(EMOTIONS);

/** Персонаж сюжета: имя (ключ) и эмоции, для которых есть портреты. */
export const characterSchema = z.object({
  id: idSchema,
  nameKey: i18nKeySchema,
  emotions: z.array(emotionSchema).min(1),
});
export const charactersSchema = z.array(characterSchema).min(1);
export type Character = z.infer<typeof characterSchema>;

/** События систем, на которые может откликнуться сцена (типы из core/events.ts; сверяет тест). */
export const STORY_EVENTS = [
  'lot.won', 'lot.closed', 'ship.arrived', 'ship.damaged', 'car.sold', 'order.done', 'loan.taken', 'branch.opened',
  'fleet.bought', 'warehouse.bought', 'tender.placed', 'world.started', 'hall.joined', 'rank.up', 'staff.hired',
] as const;

/** Именованные проверки события, которых нет в `requires` (например, продажа в плюс или в минус). */
export const STORY_WHEN = ['profitPositive', 'profitNegative'] as const;

/**
 * Когда сцена встаёт в очередь: `start` — новая игра; `tutorial:<id шага>` — шаг обучения стал текущим;
 * иначе — тип события системы. `requires` — обычное условие из данных, `when` — проверка самого события.
 */
export const storyTriggerSchema = z.object({
  on: z.union([z.literal('start'), z.string().regex(/^tutorial:[a-z][a-z0-9_]*$/), z.enum(STORY_EVENTS)]),
  requires: requiresSchema.optional(),
  when: z.enum(STORY_WHEN).optional(),
});

export const storyLineSchema = z.object({ speaker: idSchema, emotion: emotionSchema, textKey: i18nKeySchema });

/** Сцена: играет один раз; в очереди сцены идут по убыванию `priority`. */
export const sceneSchema = z.object({
  id: idSchema,
  trigger: storyTriggerSchema,
  priority: z.number().int(),
  lines: z.array(storyLineSchema).min(1).max(8),
});
export const storySchema = z.array(sceneSchema).min(1);
export type StoryScene = z.infer<typeof sceneSchema>;

/** Сюжет в сейве: сыгранные сцены и очередь на показ (v30). */
export const storyStateSchema = z.object({ seen: z.array(z.string()), queue: z.array(z.string()) });
export type StoryState = z.infer<typeof storyStateSchema>;
