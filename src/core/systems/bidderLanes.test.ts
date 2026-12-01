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
const running = (s: GameState) => s.bidding.sessions.filter((x) => x.by === 'bidder').map((x) => x.lot.id);

describe('сколько лотов ведут биддеры', () => {
  it('биддер — 1, старший — 2, вместе складываются; без биддеров — 0', () => {
    expect(bidderCapacity(base())).toBe(0);
    expect(bidderCapacity(hire(base(), 'bidder'))).toBe(1);
    expect(bidderCapacity(hire(base(), 'senior_bidder'))).toBe(2);
    expect(bidderCapacity(hire(hire(base(), 'bidder'), 'senior_bidder'))).toBe(3);
  });
  it('старший биддер открывается рангом 3', () => {
    expect(staffRoleById.get('senior_bidder')!.requires).toMatchObject({ rank: 3 });
    expect(hire({ ...base(), rank: 2 }, 'senior_bidder').staff.hired).toEqual([]);
  });
});

describe('очередь поручений по дорожкам', () => {
  it('обычный биддер: один лот за раз, остальные ждут', () => {
    const s = tickAll(at(place(hire(base(), 'bidder'), [1, 2, 3]), 1000)).state;
    expect(running(s)).toEqual(['l-0-1']);
    expect(s.bidder.orders.map((o) => o.lot.id)).toEqual(['l-0-2', 'l-0-3']);
  });

  it('старший биддер: два лота сразу, третий — когда освободится дорожка', () => {
    let s = tickAll(at(place(hire(base(), 'senior_bidder'), [1, 2, 3]), 1000)).state;
    expect(running(s)).toEqual(['l-0-1', 'l-0-2']);
    s = tickAll(at(s, 95_000)).state;
    expect(running(s)).toEqual(['l-0-3']);
  });

  it('офлайн-догон: поручения задним числом идут в две дорожки', () => {
    const r = tickAll(at(place(hire(base(), 'senior_bidder'), [1, 2, 3, 4]), DAY * 2 + 5)).state.bidding.results;
    expect([1, 2, 3, 4].map((n) => r[`l-0-${n}`]!.endedAtMs)).toEqual([90_000, 90_000, 180_000, 180_000]);
    expect(Object.values(r).every((x) => x.by === 'bidder')).toBe(true);
  });

  it('догон с одной дорожкой — как раньше, подряд', () => {
    const r = tickAll(at(place(hire(base(), 'bidder'), [1, 2, 3]), DAY * 2 + 5)).state.bidding.results;
    expect([1, 2, 3].map((n) => r[`l-0-${n}`]!.endedAtMs)).toEqual([90_000, 180_000, 270_000]);
  });
});
