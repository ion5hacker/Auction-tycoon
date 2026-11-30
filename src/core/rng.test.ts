import { describe, it, expect } from 'vitest';
import { Rng, nextFloat, seedToState, nextInt } from './rng';

describe('rng', () => {
  it('один сид — одна последовательность', () => {
    const a = Rng.from('day-1');
    const b = Rng.from('day-1');
    expect(Array.from({ length: 5 }, () => a.float())).toEqual(Array.from({ length: 5 }, () => b.float()));
  });

  it('разные сиды дают разные последовательности', () => {
    expect(Rng.from(1).float()).not.toBe(Rng.from(2).float());
  });

  it('значения в [0, 1)', () => {
    const r = Rng.from(42);
    for (let i = 0; i < 1000; i++) {
      const v = r.float();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('nextInt включает границы и не выходит за них', () => {
    let s = seedToState(7);
    const seen = new Set<number>();
    for (let i = 0; i < 500; i++) {
      const [v, ns] = nextInt(s, 1, 3);
      s = ns;
      seen.add(v);
    }
    expect([...seen].sort()).toEqual([1, 2, 3]);
  });

  it('состояние сериализуется: продолжение с сохранённого числа даёт то же', () => {
    const r = Rng.from('x');
    r.float();
    const saved = r.state;
    const [expected] = nextFloat(saved);
    expect(new Rng(saved).float()).toBe(expected);
  });
});
