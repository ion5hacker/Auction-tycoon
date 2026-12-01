import { story } from '../../data';
import type { GameEvent } from '../events';
import { allowed, enqueue, eventMatches, storyTick } from '../story/queue';
import { noop, type System } from './types';

export type StoryAction =
  | { type: 'story.tick' }
  | { type: 'story.events'; events: readonly GameEvent[] }
  /** Сцена досмотрена или пропущена: больше не играет. */
  | { type: 'story.close'; sceneId: string };

/**
 * Сюжет: сцены встают в очередь по триггерам из `story.json` (новая игра, текущий шаг обучения, события систем) и играют один раз.
 * В экономике ничего не меняет и событий не порождает. События других систем приходят от роутера.
 */
export const storySystem: System<StoryAction> = (state, action) => {
  let s = state;
  if (action?.type === 'story.tick') s = storyTick(state);
  else if (action?.type === 'story.events') {
    const due = action.events.flatMap((e) => story.filter((sc) => eventMatches(sc, e) && allowed(state, sc)).map((sc) => sc.id));
    s = enqueue(state, due);
  } else if (action?.type === 'story.close' && state.story.queue.includes(action.sceneId)) {
    const { seen, queue } = state.story;
    s = { ...state, story: { seen: [...seen, action.sceneId], queue: queue.filter((id) => id !== action.sceneId) } };
  }
  return s === state ? noop(state) : { state: s, events: [] };
};
