import { describe, it, expect } from 'vitest';
import { applyAction } from './game';
import { meetsRequires } from './requires';
import { countries, banks, staffRoleById, ranks } from '../data';
import { createInitialState, type GameState } from './state';

const at = (rank: number, over: Partial<GameState> = {}): GameState => ({ ...createInitialState('gates', 0), money: 50_000_000, rank, ...over });
const hire = (s: GameState, roleId: string) => applyAction(s, { type: 'staff.hire', roleId });
const loan = (s: GameState, bankId: string) => applyAction(s, { type: 'loan.take', bankId, amount: 1_000_000 });

describe('ограничения по рангам (из таблицы PLAN.md)', () => {
  it('ранг 1: сотрудников нет, только малый кредит, из стран только Россия', () => {
    const s = at(1);
    expect(hire(s, 'bidder').state).toBe(s);
    expect(hire(s, 'translator').state).toBe(s);
    expect(loan(s, 'small_bank').state.loans.items).toHaveLength(1); // страховка от мёртвой хватки: без денег на отправку игрок берёт малый кредит
    expect(loan(s, 'big_bank').state).toBe(s);
    expect(countries.filter((c) => meetsRequires(s, c.requires)).map((c) => c.id)).toEqual(['russia']);
  });
  it('ранг 2: первый сотрудник (биддер, переводчик); юрист и банк «Фудзи» ещё закрыты', () => {
    const s = at(2);
    expect(hire(s, 'bidder').state.staff.hired).toHaveLength(1);
    expect(hire(s, 'translator').state.staff.hired).toHaveLength(1);
    expect(hire(s, 'lawyer').state).toBe(s);
    expect(loan(s, 'big_bank').state).toBe(s);
  });
  it('ранг 3: юрист, вторая страна и большой банк (с офисом уровня 2)', () => {
    const s = at(3, { office: { level: 2, furniture: [], paidThroughDay: -1 } });
    const withLawyer = hire(s, 'lawyer').state;
    expect(withLawyer.staff.hired).toHaveLength(1);
    expect(countries.filter((c) => meetsRequires(withLawyer, c.requires)).length).toBeGreaterThanOrEqual(3);
    expect(loan(s, 'big_bank').state.loans.items).toHaveLength(1);
  });
  it('все ранги из данных рангов достижимы: каждый шлюз не выше последнего ранга и совпадает с таблицей', () => {
    const last = ranks.at(-1)!.rank;
    for (const r of staffRoleById.values()) expect(r.requires.rank ?? 1).toBeLessThanOrEqual(last);
    for (const b of banks) expect(b.requires.rank ?? 1).toBeLessThanOrEqual(last);
    expect(staffRoleById.get('bidder')!.requires.rank).toBe(2);
    expect(staffRoleById.get('lawyer')!.requires.rank).toBe(3);
  });
});
