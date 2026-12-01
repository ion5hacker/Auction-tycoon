import { balance, sceneById, story } from '../../data';
import type { StoryScene } from '../../schemas/story';
import type { GameEvent } from '../events';
import { meetsRequires } from '../requires';
import type { GameState } from '../state';
import { currentTutorialStep } from '../tutorial/steps';

/** Очередь сюжетных сцен: чистые функции над состоянием (их зовут система `story` и создание новой игры). */
const TUTORIAL = 'tutorial:';
const priority = (id: string): number => sceneById.get(id)?.priority ?? 0;
export const allowed = (s: GameState, scene: StoryScene): boolean => !scene.trigger.requires || meetsRequires(s, scene.trigger.requires);

/** Проверка самого события из `when` (то, чего нет в состоянии: например, продажа в минус). */
export function eventMatches(scene: StoryScene, e: GameEvent): boolean {
  if (scene.trigger.on !== e.type) return false;
  const when = scene.trigger.when;
  if (!when) return true;
  if (e.type !== 'car.sold') return false;
  return when === 'profitPositive' ? e.profit > 0 : e.profit < 0;
}

/**
 * Ставит сцены в очередь (уже сыгранные и стоящие — нет). Очередь — по убыванию важности, при равной — по порядку прихода;
 * длиннее `balance.story.maxQueue` не бывает: менее важные лишние сцены считаются сыгранными, чтобы долгий офлайн не высыпал весь сюжет.
 */
export function enqueue(state: GameState, ids: readonly string[]): GameState {
  const { seen, queue } = state.story;
  const fresh = [...new Set(ids)].filter((id) => !seen.includes(id) && !queue.includes(id));
  if (fresh.length === 0) return state;
  const ordered = [...queue, ...fresh].map((id, i) => ({ id, i })).sort((a, b) => priority(b.id) - priority(a.id) || a.i - b.i).map((x) => x.id);
  const keep = ordered.slice(0, balance.story.maxQueue);
  const dropped = ordered.slice(balance.story.maxQueue);
  return { ...state, story: { seen: dropped.length ? [...seen, ...dropped] : seen, queue: keep } };
}

/** Убирает из очереди сцены, к которым игрок уже не относится (шаг обучения пройден или обучение пропущено). */
function dropStale(state: GameState, currentOn: string | null): GameState {
  const stale = state.story.queue.filter((id) => {
    const on = sceneById.get(id)?.trigger.on ?? '';
    return on.startsWith(TUTORIAL) && on !== currentOn;
  });
  if (stale.length === 0) return state;
  return { ...state, story: { seen: [...state.story.seen, ...stale], queue: state.story.queue.filter((id) => !stale.includes(id)) } };
}

export function storyTick(state: GameState): GameState {
  const step = currentTutorialStep(state);
  const currentOn = step ? `${TUTORIAL}${step.id}` : null;
  const s = dropStale(state, currentOn);
  const due = story.filter((sc) => (sc.trigger.on === 'start' || sc.trigger.on === currentOn) && allowed(s, sc)).map((sc) => sc.id);
  return enqueue(s, due);
}

