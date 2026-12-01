import { describe, expect, it } from 'vitest';
import { auctions, balance, carById, countryById, dealers } from '../../data';
import { cars, remarks } from '../../data';
import { generateLots } from './generate';
import { inspectorReport } from './inspect';
import { createInitialState, type GameState } from '../state';
import { dealerCeiling, fraudLoss, hasHiddenIssues } from '../sales/pricing';
import { mkLot } from '../testing/bidKit';

const all = Array.from({ length: 60 }, (_, d) => auctions.flatMap((h) => generateLots(h, d, 'fraud'))).flat();
const s0 = createInitialState('fraud', 0);
const hire = (s: GameState, traits: string[] = []): GameState => ({
  ...s, rank: 3, staff: { ...s.staff, hired: [{ id: 'i', roleId: 'inspector', traits, level: 1 } as never] },
});

describe('мошенничество в лотах', () => {
  it('доля лотов с подвохом ≈ balance.fraud.chance, виды — по весам', () => {
    const share = all.filter((l) => l.hidden.fraud).length / all.length;
    expect(share).toBeGreaterThan(balance.fraud.chance * 0.7);
    expect(share).toBeLessThan(balance.fraud.chance * 1.3);
    const odo = all.filter((l) => l.hidden.fraud === 'rolled_back_odometer').length;
    const flood = all.filter((l) => l.hidden.fraud === 'flood').length;
    expect(odo).toBeGreaterThan(flood); // weight 5 vs 2
  });

  it('свой поток ГСЧ: без мошенничества лоты те же самые, кроме поля fraud', () => {
    const hall = auctions[0]!;
    const noFraud = { cars, remarks, balance: { ...balance, fraud: { ...balance.fraud, chance: 0 } } };
    const a = generateLots(hall, 3, 'same');
    const b = generateLots(hall, 3, 'same', noFraud);
    expect(b.map((l) => ({ ...l, hidden: { ...l.hidden, fraud: null } }))).toEqual(a.map((l) => ({ ...l, hidden: { ...l.hidden, fraud: null } })));
    expect(b.every((l) => l.hidden.fraud === null)).toBe(true);
  });

  it('подвох — скрытое состояние; дилер, вскрыв, платит за вычетом потери вида', () => {
    const lot = mkLot({ hidden: { trueGrade: '4', hiddenDefects: [], fraud: 'flood' }, grade: '4' });
    expect(hasHiddenIssues(lot)).toBe(true);
    expect(fraudLoss(lot)).toBe(balance.fraud.types.flood.loss);
    const args = [carById.get(lot.modelId)!, countryById.get('russia')!, { ...dealers[0]!, budget: 1e12 }] as const;
    const blind = dealerCeiling(lot, ...args, false, 0);
    const found = dealerCeiling(lot, ...args, true, 0);
    expect(found / blind).toBeCloseTo(1 - balance.fraud.types.flood.loss, 2);
  });
});

describe('инспектор', () => {
  const frauds = all.filter((l) => l.hidden.fraud);
  const clean = all.filter((l) => !l.hidden.fraud).slice(0, 50);

  it('без инспектора отчёта нет; чистый лот — «не нашёл» (ложных тревог нет)', () => {
    expect(inspectorReport(s0, frauds[0]!)).toBeNull();
    for (const l of clean) expect(inspectorReport(hire(s0), l)).toEqual({ kind: 'clean' });
  });

  it('замечает подвох примерно в inspectorChance случаев; детерминирован; «зоркий» видит больше', () => {
    const seen = (s: GameState) => frauds.filter((l) => inspectorReport(s, l)?.kind === 'suspect').length / frauds.length;
    const base = seen(hire(s0));
    expect(base).toBeGreaterThan(balance.fraud.inspectorChance - 0.15);
    expect(base).toBeLessThan(Math.min(1, balance.fraud.inspectorChance + 0.15));
    expect(inspectorReport(hire(s0), frauds[0]!)).toEqual(inspectorReport(hire(s0), frauds[0]!));
    expect(seen(hire(s0, ['keen_eye']))).toBeGreaterThanOrEqual(base);
    const r = frauds.map((l) => inspectorReport(hire(s0), l)).find((x) => x?.kind === 'suspect');
    expect(r).toMatchObject({ kind: 'suspect' });
  });
});
