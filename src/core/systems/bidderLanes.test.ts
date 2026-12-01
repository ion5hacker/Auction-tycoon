import { describe, expect, it } from 'vitest';
import { balance, staffRoleById } from '../../data';
import { applyAction, tickAll } from '../game';
import type { Lot } from '../lots/types';
import { bidderCapacity } from '../staff/effects';
import { createInitialState, type GameState } from '../state';
import { at, mkLot, QUIET } from '../testing/bidKit';

const DAY = balance.dayLengthMinutes * 60_000;
const lotN = (n: number, seconds = 90): Lot => mkLot({ ...QUIET, id: `l-0-${n}`, number: n, seconds });
const hire = (s: GameState, roleId: string) => applyAction(s, { type: 'staff.hire', roleId }).state;
const base = () => ({ ...createInitialState('lanes', 0), rank: 3 });
const place = (s: GameState, ns: number[], seconds = 90) => ns.reduce((acc, n) => applyAction(acc, { type: 'bidder.place', lot: lotN(n, seconds), limit: 250_000 }).state, s);
/** A bidder trained to level 2 (two lots at once) — what "senior bidder" became. */
const levelTwo = (s: GameState): GameState => {
  const h = hire(s, 'bidder');
  return { ...h, staff: { ...h.staff, hired: h.staff.hired.map((e) => (e.roleId === 'bidder' ? { ...e, level: 2 } : e)) } };
};
/** A senior bidder hired before the role was retired (old saves): still works. */
const legacySenior = (s: GameState): GameState => ({
  ...s, staff: { ...s.staff, hired: [...s.staff.hired, { id: 'senior_bidder-9', roleId: 'senior_bidder', level: 1, traits: [], hiredAtMs: 0, trainingUntilMs: null, fatigue: 0, restUntilMs: null }] },
});
const running = (s: GameState) => s.bidding.sessions.filter((x) => x.by === 'bidder').map((x) => x.lot.id);

describe('сколько лотов ведут биддеры', () => {
  it('биддер — 1, биддер 2-го уровня — 2, старый «старший» — 2, вместе складываются; без биддеров — 0', () => {
    expect(bidderCapacity(base())).toBe(0);
    expect(bidderCapacity(hire(base(), 'bidder'))).toBe(1);
    expect(bidderCapacity(levelTwo(base()))).toBe(2);
    expect(bidderCapacity(legacySenior(base()))).toBe(2);
    expect(bidderCapacity(legacySenior(hire(base(), 'bidder')))).toBe(3);
  });
  it('«старший биддер» больше не нанимается: его заменил биддер 2-го уровня', () => {
    expect(staffRoleById.get('senior_bidder')!.retired).toBe(true);
    expect(hire(base(), 'senior_bidder').staff.hired).toEqual([]);
  });
});

describe('очередь поручений по дорожкам', () => {
  it('обычный биддер: один лот за раз, остальные ждут', () => {
    const s = tickAll(at(place(hire(base(), 'bidder'), [1, 2, 3]), 1000)).state;
    expect(running(s)).toEqual(['l-0-1']);
    expect(s.bidder.orders.map((o) => o.lot.id)).toEqual(['l-0-2', 'l-0-3']);
  });

  it('старший биддер: два лота сразу, третий — когда освободится дорожка', () => {
    let s = tickAll(at(place(levelTwo(base()), [1, 2, 3]), 1000)).state;
    expect(running(s)).toEqual(['l-0-1', 'l-0-2']);
    s = tickAll(at(s, 95_000)).state;
    expect(running(s)).toEqual(['l-0-3']);
  });

  it('офлайн-догон: поручения задним числом идут в две дорожки', () => {
    const r = tickAll(at(place(levelTwo(base()), [1, 2, 3, 4]), DAY * 2 + 5)).state.bidding.results;
    expect([1, 2, 3, 4].map((n) => r[`l-0-${n}`]!.endedAtMs)).toEqual([90_000, 90_000, 180_000, 180_000]);
    expect(Object.values(r).every((x) => x.by === 'bidder')).toBe(true);
  });

  it('догон с одной дорожкой — как раньше, подряд', () => {
    const r = tickAll(at(place(hire(base(), 'bidder'), [1, 2, 3]), DAY * 2 + 5)).state.bidding.results;
    expect([1, 2, 3].map((n) => r[`l-0-${n}`]!.endedAtMs)).toEqual([90_000, 180_000, 270_000]);
  });
});
