import { balance, carById, sceneById, story } from '../../data';
import type { PostcardWhen, StoryScene } from '../../schemas/story';
import { bonusModels } from '../collection/info';
import { gameDay } from '../day';
import type { GameState } from '../state';
import { allowed, enqueue } from './queue';

/**
 * Открытки Гэна после финала (`balance.story.postcards`): он уехал на Хоккайдо, но пишет — раз в `everyDays` игровых дней
 * по одной, пока не кончатся. Открытка с намёком (`when`) — о механике, которой игрок не пользуется; если игрок механику
 * освоил, намёк не приходит вовсе. Внутри вида — по порядку в данных.
 */
const hints: Record<PostcardWhen, (s: GameState) => boolean> = {
  noBranches: (s) => s.branches.owned.length === 0,
  noWarehouses: (s) => s.warehouses.owned.length === 0,
  noFleet: (s) => s.fleet.owned.length === 0,
  collectionIncomplete: (s) => bonusModels(s) < balance.collection.maxModels,
  // Ни одной легенды не продано (модели продаж — в статистике достижений).
  classicsUntouched: (s) => !s.achievements.models.some((id) => carById.get(id)?.legend === true),
};

const isPostcard = (sc: StoryScene | undefined): sc is StoryScene => sc?.trigger.on === 'postcard';

/**
 * Следующая открытка. Намёки и обычные чередуются: после намёка — обычная, после обычной — намёк, который сейчас к месту
 * (пять наставлений подряд — уже не открытки, а лекция). Нет нужного вида — любой. null — писать нечего.
 */
export function nextPostcard(s: GameState): StoryScene | null {
  const left = story.filter((sc) => isPostcard(sc) && !s.story.seen.includes(sc.id) && !s.story.queue.includes(sc.id) && allowed(s, sc));
  const hint = left.find((sc) => sc.trigger.when !== undefined && hints[sc.trigger.when as PostcardWhen](s));
  const plain = left.find((sc) => sc.trigger.when === undefined);
  const last = [...s.story.seen].reverse().map((id) => sceneById.get(id)).find(isPostcard);
  const hintFirst = last?.trigger.when === undefined;
  return (hintFirst ? (hint ?? plain) : (plain ?? hint)) ?? null;
}

/**
 * Тик открыток: после финала отмечает день (отсчёт), через `everyDays` дней ставит в пустую очередь следующую открытку
 * и отмечает день снова. Очередь занята — ждём: открытка не перебивает сцены. Долгий офлайн даёт одну открытку, а не все.
 */
export function postcardTick(s: GameState): GameState {
  const { afterScene, everyDays } = balance.story.postcards;
  if (!s.story.seen.includes(afterScene)) return s;
  const today = gameDay(s);
  if (s.story.postcardDay === null) return { ...s, story: { ...s.story, postcardDay: today } };
  if (s.story.queue.length > 0 || today - s.story.postcardDay < everyDays) return s;
  const next = nextPostcard(s);
  if (!next) return s;
  const queued = enqueue(s, [next.id]);
  return { ...queued, story: { ...queued.story, postcardDay: today } };
}
