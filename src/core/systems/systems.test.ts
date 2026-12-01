import { describe, it, expect } from 'vitest';
import { ROUTES } from '../router';
import { createInitialState } from '../state';
import { progressionSystem } from './progression';
import { rivalsSystem } from './rivals';
import type { System } from './types';

describe('системы', () => {
  const state = createInitialState('t', 0);
  // Все системы таблицы маршрутов и те, кому роутер раздаёт события напрямую.
  const all: [string, System<never>][] = [
    ...ROUTES.map((r): [string, System<never>] => [r.prefixes.join('/'), r.system as System<never>]),
    ['progress', progressionSystem as System<never>],
    ['rival', rivalsSystem as System<never>],
  ];

  it.each(all)('%s: незнакомое действие не меняет состояние', (_name, sys) => {
    const r = sys(state, { type: 'unknown.action' } as never);
    expect(r.state).toBe(state);
    expect(r.events).toEqual([]);
  });
});
