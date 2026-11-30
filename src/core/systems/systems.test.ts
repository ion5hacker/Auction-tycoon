import { describe, it, expect } from 'vitest';
import * as systems from './index';
import { createInitialState } from '../state';

describe('заготовки систем', () => {
  const state = createInitialState('t', 0);
  const all = Object.entries(systems).filter(([k]) => k.endsWith('System'));

  it('зарегистрированы все 12 систем', () => expect(all).toHaveLength(12));

  it.each(all)('%s не меняет состояние', (_name, sys) => {
    const r = (sys as systems.System)(state, null);
    expect(r.state).toBe(state);
    expect(r.events).toEqual([]);
  });
});
