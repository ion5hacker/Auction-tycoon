import { describe, expect, it } from 'vitest';
import { balance, carById, countries, countryById, dealerById, dealers } from '../../data';
import { meetsRequires } from '../requires';
import { createInitialState, type GameState } from '../state';
import { dealerBoard, lotMatches } from './board';

const s1 = createInitialState('board', 0);
const dayMs = balance.dayLengthMinutes * 60_000;
const atDay = (s: GameState, day: number): GameState => ({ ...s, clock: { ...s.clock, gameMs: day * dayMs + 1000 } });
const rich: GameState = { ...s1, rank: 6, office: { ...s1.office, level: 3 }, staff: { ...s1.staff, hired: [{ id: 'l', roleId: 'lawyer', traits: [], level: 1 } as never] } };

describe('доска объявлений дилеров', () => {
  it('ранг 1: одно объявление — от дилера открытой России; модель, которую Россия берёт; цена в тысячах', () => {
    const board = dealerBoard(s1);
    expect(board.map((w) => w.dealerId).sort()).toEqual(dealers.filter((d) => d.countryId === 'russia').map((d) => d.id).sort());
    const w = board[0]!;
    const russia = countryById.get('russia')!;
    expect(russia.wantedClasses).toContain(carById.get(w.modelId)!.class);
    expect(balance.board.grades).toContain(w.minGrade);
    expect(w.price % 1000).toBe(0);
    expect(w.price).toBeGreaterThan(0);
  });

  it('детерминирована в пределах дня, меняется со днём; открытие стран не меняет объявления остальных', () => {
    expect(dealerBoard(atDay(s1, 3))).toEqual(dealerBoard({ ...atDay(s1, 3), clock: { ...s1.clock, gameMs: 3 * dayMs + dayMs - 1 } }));
    const days = new Set(Array.from({ length: 12 }, (_, d) => JSON.stringify(dealerBoard(atDay(s1, d)))));
    expect(days.size).toBeGreaterThan(3);
    const vadimRich = dealerBoard(atDay(rich, 5)).find((w) => w.dealerId === 'dealer_vadim');
    expect(vadimRich?.modelId).toBe(dealerBoard(atDay(s1, 5))[0]!.modelId);
  });

  it('открытые страны — больше объявлений; США/Британия — только машины 25+ лет', () => {
    const board = dealerBoard(rich);
    const open = new Set(countries.filter((c) => meetsRequires(rich, c.requires)).map((c) => c.id));
    expect(board.length).toBe(dealers.filter((d) => open.has(d.countryId)).length);
    for (const w of board.filter((x) => ['usa', 'uk'].includes(dealerById.get(x.dealerId)!.countryId))) {
      expect(balance.market.referenceYear - w.minYear).toBeGreaterThanOrEqual(25);
    }
  });

  it('лот подходит: та же модель, оценка не хуже, год не старше', () => {
    const w = { dealerId: 'dealer_vadim', modelId: 'tomowa_corolo', minGrade: '4', minYear: 2020, price: 1 };
    expect(lotMatches({ modelId: 'tomowa_corolo', grade: '4.5', year: 2021 }, w)).toBe(true);
    expect(lotMatches({ modelId: 'tomowa_corolo', grade: '4', year: 2020 }, w)).toBe(true);
    expect(lotMatches({ modelId: 'tomowa_corolo', grade: '3.5', year: 2021 }, w)).toBe(false);
    expect(lotMatches({ modelId: 'tomowa_corolo', grade: '4.5', year: 2019 }, w)).toBe(false);
    expect(lotMatches({ modelId: 'nisun_notey', grade: '5', year: 2022 }, w)).toBe(false);
  });
});
