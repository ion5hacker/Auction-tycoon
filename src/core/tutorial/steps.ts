import { tutorial } from '../../data';
import type { TutorialStep } from '../../schemas/tutorial';
import type { GameState } from '../state';

type Done = TutorialStep['done'];

/** Игрок уже прошёл дальше: любая завершённая сделка закрывает все шаги до продажи включительно. */
const soldBefore = (s: GameState): boolean => s.sales.stats.deals > 0;

/** Шаг выполнен? Только чтение состояния: ничего не хранится, поэтому прогресс не может разойтись с игрой. */
const predicates: Record<Done, (s: GameState) => boolean> = {
  bidStarted: (s) => s.bidding.sessions.length > 0 || Object.keys(s.bidding.results).length > 0 || s.purchases.length > 0 || s.garage.length > 0 || soldBefore(s),
  lotWon: (s) => s.purchases.length > 0 || s.garage.length > 0 || Object.values(s.bidding.results).some((r) => r.status === 'won') || soldBefore(s),
  paid: (s) => s.garage.length > 0 || soldBefore(s),
  shipped: (s) => s.garage.some((c) => c.shipment) || soldBefore(s),
  arrived: (s) => s.garage.some((c) => c.status === 'arrived') || soldBefore(s),
  sold: soldBefore,
};

/** Номер текущего шага: первый невыполненный среди тех, что ещё не пройдены (`tutorial.reached`). Равен длине — пройдено всё. */
export function tutorialIndex(state: GameState): number {
  for (let i = state.tutorial.reached; i < tutorial.length; i++) if (!predicates[tutorial[i]!.done](state)) return i;
  return tutorial.length;
}

/**
 * Текущий шаг обучения. null — обучение пропущено или пройдено. Пройденные шаги не возвращаются, даже если следов
 * в состоянии уже нет (итоги проигранных лотов удаляются через два дня): их число запоминает тик обучения.
 */
export function currentTutorialStep(state: GameState): TutorialStep | null {
  if (state.tutorial.skipped) return null;
  return tutorial[tutorialIndex(state)] ?? null;
}
