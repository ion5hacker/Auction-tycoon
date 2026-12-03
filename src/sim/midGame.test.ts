import { describe, it, expect } from 'vitest';
import { parseSave } from '../save/codec';
import { midGame } from './midGame';

describe('midGame: середина партии для смоука вёрстки', () => {
  const s = midGame();

  it('есть всё, ради чего смоук открывает экраны на 360 px: машина на складе, заказы, кредит, штат', () => {
    expect(s.garage.some((c) => c.status === 'in_garage')).toBe(true);
    expect(s.orders.open.length).toBeGreaterThan(0);
    expect(s.loans.items).toHaveLength(1);
    expect(s.staff.hired.length).toBeGreaterThanOrEqual(6);
    expect(s.rank).toBeGreaterThanOrEqual(4);
    expect(s.tutorial.skipped).toBe(true);
    expect(s.story.queue).toEqual([]);
  });

  it('сейв читается игрой: JSON → parseSave без потерь', () => {
    expect(parseSave(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });

  it('детерминирован', () => {
    expect(midGame()).toEqual(s);
  });
});
