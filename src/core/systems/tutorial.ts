import { noop, type System } from './types';

export type TutorialAction = { type: 'tutorial.skip' };

/** Обучение: игрок может отказаться. Остальное считается по состоянию (core/tutorial/steps.ts). */
export const tutorialSystem: System<TutorialAction> = (state, action) =>
  action?.type === 'tutorial.skip' && !state.tutorial.skipped ? { state: { ...state, tutorial: { skipped: true } }, events: [] } : noop(state);
