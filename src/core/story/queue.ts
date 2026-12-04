import { balance, countryById, dealerById, sceneById, story } from '../../data';
import type { StoryCue, StoryScene } from '../../schemas/story';
import { accreditationSuspended } from '../loans/info';
import { worstSaturation } from '../market/saturation';
import { huntedModels, rivalsOpen } from '../rivals/info';
import type { GameEvent } from '../events';
import { meetsRequires } from '../requires';
import type { GameState } from '../state';
import { currentTutorialStep } from '../tutorial/steps';

/** Очередь сюжетных сцен: чистые функции над состоянием (их зовут система `story` и создание новой игры). */
const TUTORIAL = 'tutorial:';
const priority = (id: string): number => sceneById.get(id)?.priority ?? 0;
export const allowed = (s: GameState, scene: StoryScene): boolean => !scene.trigger.requires || meetsRequires(s, scene.trigger.requires);

/** Валюта продажи (страна дилера) не рубль: первая такая сделка — сцена про курсы. */
const foreignSale = (dealerId: string): boolean => {
  const dealer = dealerById.get(dealerId);
  const country = dealer && countryById.get(dealer.countryId);
  return !!country && country.currency !== 'RUB';
};

/** Событие подходит сцене: тот же тип, поля из `match` совпадают, проверка `when` (то, чего нет в состоянии) выполнена. */
export function eventMatches(scene: StoryScene, e: GameEvent): boolean {
  const { on, match, when } = scene.trigger;
  if (on !== e.type) return false;
  const fields = e as unknown as Record<string, unknown>;
  if (match && !Object.entries(match).every(([k, v]) => fields[k] === v)) return false;
  if (!when) return true;
  if (e.type !== 'car.sold') return false;
  if (when === 'profitPositive') return e.profit > 0;
  if (when === 'profitNegative') return e.profit < 0;
  return when === 'foreignCurrency' && foreignSale(e.dealerId);
}

/** Проверки состояния для триггера `state`. */
const stateChecks: Record<string, (s: GameState) => boolean> = {
  accreditationSuspended,
  // Цена какой-то модели в какой-то стране просела от завоза на 10% и больше.
  marketSaturated: (s) => worstSaturation(s) <= 0.9,
  // Соперники открыты и охотятся на модели, которые игрок берёт чаще всего.
  rivalsHunting: (s) => rivalsOpen(s) && huntedModels(s.rivals).length > 0,
};

/**
 * Ставит сцены в очередь (уже сыгранные и стоящие — нет). Первая в очереди может уже идти на экране, её не сдвигаем;
 * остальные — по убыванию важности, при равной — по порядку прихода. Длиннее `balance.story.maxQueue` очередь не бывает:
 * менее важные лишние сцены считаются сыгранными, чтобы долгий офлайн не высыпал весь сюжет.
 */
export function enqueue(state: GameState, ids: readonly string[]): GameState {
  const { seen, queue } = state.story;
  const fresh = [...new Set(ids)].filter((id) => !seen.includes(id) && !queue.includes(id));
  if (fresh.length === 0) return state;
  const [head, ...rest] = queue;
  const sorted = [...rest, ...fresh].map((id, i) => ({ id, i })).sort((a, b) => priority(b.id) - priority(a.id) || a.i - b.i).map((x) => x.id);
  const ordered = head === undefined ? sorted : [head, ...sorted];
  const keep = ordered.slice(0, balance.story.maxQueue);
  const dropped = ordered.slice(balance.story.maxQueue);
  return { ...state, story: { ...state.story, seen: dropped.length ? [...seen, ...dropped] : seen, queue: keep } };
}

/** Сцены по подсказке из интерфейса (`cue:<имя>`). */
export const cueScenes = (state: GameState, cue: StoryCue): string[] =>
  story.filter((sc) => sc.trigger.on === `cue:${cue}` && allowed(state, sc)).map((sc) => sc.id);

/** Показать сыгранную сцену ещё раз (из Настроек): встаёт первой, после показа снова считается сыгранной. */
export function replay(state: GameState, sceneId: string): GameState {
  if (!sceneById.has(sceneId) || state.story.queue[0] === sceneId) return state;
  const queue = [sceneId, ...state.story.queue.filter((id) => id !== sceneId)];
  const keep = queue.slice(0, balance.story.maxQueue);
  const seen = [...state.story.seen.filter((id) => id !== sceneId), ...queue.slice(balance.story.maxQueue)];
  return { ...state, story: { ...state.story, seen, queue: keep } };
}

/** Убирает из очереди сцены, к которым игрок уже не относится (шаг обучения пройден или обучение пропущено). */
function dropStale(state: GameState, currentOn: string | null): GameState {
  const stale = state.story.queue.filter((id) => {
    const on = sceneById.get(id)?.trigger.on ?? '';
    return on.startsWith(TUTORIAL) && on !== currentOn;
  });
  if (stale.length === 0) return state;
  return { ...state, story: { ...state.story, seen: [...state.story.seen, ...stale], queue: state.story.queue.filter((id) => !stale.includes(id)) } };
}

export function storyTick(state: GameState): GameState {
  const step = currentTutorialStep(state);
  const currentOn = step ? `${TUTORIAL}${step.id}` : null;
  const s = dropStale(state, currentOn);
  const due = story
    .filter((sc) => {
      const { on, when } = sc.trigger;
      const now = on === 'start' || on === currentOn || (on === 'state' && !!when && stateChecks[when]?.(s) === true);
      return now && allowed(s, sc);
    })
    .map((sc) => sc.id);
  return enqueue(s, due);
}
