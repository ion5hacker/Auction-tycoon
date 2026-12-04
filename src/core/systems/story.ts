import { story } from '../../data';
import type { GameEvent } from '../events';
import type { StoryCue } from '../../schemas/story';
import { allowed, cueScenes, enqueue, eventMatches, replay, storyTick } from '../story/queue';
import { postcardTick } from '../story/postcards';
import { noop, type System } from './types';

export type StoryAction =
  | { type: 'story.tick' }
  | { type: 'story.events'; events: readonly GameEvent[] }
  /** Сцена досмотрена или пропущена: больше не играет. */
  | { type: 'story.close'; sceneId: string }
  /** Интерфейс показал то, на что есть сцена (например, замечания инспектора без переводчика). */
  | { type: 'story.cue'; cue: StoryCue }
  /** Показать сцену ещё раз (Настройки: «Показать пролог снова»). */
  | { type: 'story.replay'; sceneId: string };

/**
 * Сюжет: сцены встают в очередь по триггерам из `story.json` (новая игра, текущий шаг обучения, события систем) и играют один раз;
 * после финала раз в несколько недель приходят открытки Гэна (core/story/postcards.ts).
 * В экономике ничего не меняет и событий не порождает. События других систем приходят от роутера.
 */
export const storySystem: System<StoryAction> = (state, action) => {
  let s = state;
  if (action?.type === 'story.tick') s = postcardTick(storyTick(state));
  else if (action?.type === 'story.events') {
    const due = action.events.flatMap((e) => story.filter((sc) => eventMatches(sc, e) && allowed(state, sc)).map((sc) => sc.id));
    s = enqueue(state, due);
  } else if (action?.type === 'story.cue') s = enqueue(state, cueScenes(state, action.cue));
  else if (action?.type === 'story.replay') s = replay(state, action.sceneId);
  else if (action?.type === 'story.close' && state.story.queue.includes(action.sceneId)) {
    const { seen, queue } = state.story;
    s = { ...state, story: { ...state.story, seen: [...seen, action.sceneId], queue: queue.filter((id) => id !== action.sceneId) } };
  }
  return s === state ? noop(state) : { state: s, events: [] };
};
