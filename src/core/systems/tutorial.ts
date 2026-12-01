import { tutorialIndex } from '../tutorial/steps';
import { noop, type System } from './types';

export type TutorialAction = { type: 'tutorial.skip' } | { type: 'tutorial.tick' };

/**
 * Обучение: игрок может отказаться; шаги считаются по состоянию (core/tutorial/steps.ts), а тик запоминает,
 * сколько их уже пройдено, — чтобы шаг не вернулся, когда его следы из состояния пропали.
 */
export const tutorialSystem: System<TutorialAction> = (state, action) => {
  if (action?.type === 'tutorial.skip') return state.tutorial.skipped ? noop(state) : { state: { ...state, tutorial: { ...state.tutorial, skipped: true } }, events: [] };
  if (action?.type !== 'tutorial.tick' || state.tutorial.skipped) return noop(state);
  const reached = tutorialIndex(state);
  return reached === state.tutorial.reached ? noop(state) : { state: { ...state, tutorial: { ...state.tutorial, reached } }, events: [] };
};
