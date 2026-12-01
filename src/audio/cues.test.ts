import { describe, expect, it, vi } from 'vitest';
import { createInitialState } from '../core/state';
import { applyAction } from '../core/game';
import { mkLot, QUIET, hall } from '../core/testing/bidKit';
import { soundsFor } from './cues';
import { vibrate } from './haptics';

const s0 = createInitialState('cues', 0);

describe('какие звуки играть', () => {
  it('итог торгов: победа — фанфары, остальное — молоток; продажа и задание — деньги', () => {
    expect(soundsFor([{ type: 'lot.closed', lotId: 'a', status: 'won', leader: 'player', price: 1 }], s0, s0)).toEqual(['win']);
    expect(soundsFor([{ type: 'lot.closed', lotId: 'a', status: 'lost', leader: 'npc', price: 1 }], s0, s0)).toEqual(['hammer']);
    expect(soundsFor([{ type: 'car.sold', carId: 'c', dealerId: 'dealer_vadim', price: 1, profit: 1 }], s0, s0)).toEqual(['money']);
    expect(soundsFor([], s0, s0)).toEqual([]);
  });

  it('ставка игрока: принята — щелчок, отклонена — ошибка', () => {
    const started = applyAction(s0, { type: 'bid.start', lot: mkLot({ ...QUIET, id: 'l' }), hall }).state;
    const placed = applyAction(started, { type: 'bid.place', lotId: 'l' }).state;
    expect(soundsFor([], started, placed, { type: 'bid.place', lotId: 'l' })).toEqual(['bid']);
    expect(soundsFor([], started, started, { type: 'bid.place', lotId: 'nope' })).toEqual(['error']);
  });

  it('перебивка: в своих торгах лидер сменился с игрока на другого (у биддера и брошенных — нет)', () => {
    const started = applyAction(s0, { type: 'bid.start', lot: mkLot({ ...QUIET, id: 'l' }), hall }).state;
    const lead = applyAction(started, { type: 'bid.place', lotId: 'l' }).state;
    const other = (by: 'player' | 'bidder', dropped = false) => ({
      ...lead,
      bidding: { ...lead.bidding, sessions: lead.bidding.sessions.map((x) => ({ ...x, by, dropped, leader: 'npc-1' })) },
    });
    const asBefore = (by: 'player' | 'bidder') => ({ ...lead, bidding: { ...lead.bidding, sessions: lead.bidding.sessions.map((x) => ({ ...x, by })) } });
    expect(soundsFor([], lead, other('player'))).toEqual(['outbid']);
    expect(soundsFor([], asBefore('bidder'), other('bidder'))).toEqual([]);
    expect(soundsFor([], lead, other('player', true))).toEqual([]);
  });
});

describe('вибрация', () => {
  it('по узору, если включена и поддерживается; иначе тихо', () => {
    const nav = { vibrate: vi.fn(() => true) };
    expect(vibrate('win', true, nav)).toBe(true);
    expect(nav.vibrate).toHaveBeenCalledWith([30, 60, 30, 60, 80]);
    expect(vibrate('win', false, nav)).toBe(false);
    expect(vibrate('money', true, nav)).toBe(false); // для денег вибрации нет
    expect(vibrate('bid', true, {})).toBe(false); // iOS: нет navigator.vibrate
    expect(vibrate('bid', true, { vibrate: () => { throw new Error('blocked'); } })).toBe(false);
  });
});
