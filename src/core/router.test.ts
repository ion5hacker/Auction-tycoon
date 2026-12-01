import { describe, expect, it } from 'vitest';
import { createInitialState } from './state';
import { buildRouteTable, prefixOf, route, ROUTES, via, type GameAction } from './router';
import { biddingSystem } from './systems/bidding';
import { staffSystem } from './systems/staff';

describe('роутер действий', () => {
  it('у каждого префикса ровно одна система; дубль — ошибка при загрузке', () => {
    const prefixes = ROUTES.flatMap((r) => [...r.prefixes]);
    expect(new Set(prefixes).size).toBe(prefixes.length);
    expect(() => buildRouteTable([via(['staff'], staffSystem), via(['staff'], staffSystem)])).toThrow(/staff/);
  });

  it('префикс — до первой точки; неизвестное или кривое действие не меняет состояние', () => {
    expect(prefixOf('bidder.take')).toBe('bidder');
    expect(prefixOf('bid.start')).toBe('bid');
    expect(prefixOf('nodot')).toBe('');
    const s = createInitialState('router', 0);
    expect(route(s, { type: 'nope.x' } as unknown as GameAction).state).toBe(s);
    expect(route(s, null as unknown as GameAction).state).toBe(s);
  });

  it('действие доходит до своей системы', () => {
    const s = { ...createInitialState('router', 0), rank: 3, money: 10_000_000 };
    expect(route(s, { type: 'staff.hire', roleId: 'bidder' }).state.staff.hired).toHaveLength(1);
  });

  it('типы: система обязана покрывать все свои префиксы, чужих действий GameAction не принимает', () => {
    // @ts-expect-error — у торгов есть действия `neg.*`, без префикса 'neg' они бы потерялись
    via(['bid'], biddingSystem);
    // @ts-expect-error — такого действия нет ни у одной системы
    const bad: GameAction = { type: 'bogus.x' };
    void bad;
    const ok: GameAction = { type: 'staff.tick' };
    expect(ok.type).toBe('staff.tick');
  });
});
