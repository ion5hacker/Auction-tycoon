import { describe, expect, it } from 'vitest';
import { auctions, balance, cars, remarkById, remarks } from '../../data';
import { generateLots } from './generate';
import type { Lot } from './types';

const hall = auctions[0]!;
const lotsOf = (seed: string, days = 40): Lot[] =>
  Array.from({ length: days }, (_, d) => generateLots(hall, d, seed)).flat();
const all = lotsOf('remarks');
const order = balance.lots.gradeOrder;
const isBad = (l: Lot) => l.hidden.hiddenDefects.length > 0 || order.indexOf(l.hidden.trueGrade) > order.indexOf(l.grade);
const isGood = (l: Lot) => order.indexOf(l.hidden.trueGrade) < order.indexOf(l.grade);
const kinds = (l: Lot, when: string) => l.remarks.filter((id) => remarkById.get(id)!.when === when);

describe('замечания инспектора в лотах', () => {
  it('детерминированы и состоят из известных id без повторов', () => {
    expect(lotsOf('remarks', 5)).toEqual(lotsOf('remarks', 5));
    for (const l of all) {
      expect(new Set(l.remarks).size, l.id).toBe(l.remarks.length);
      for (const id of l.remarks) expect(remarkById.has(id), id).toBe(true);
    }
  });

  it('не меняют остальные характеристики лотов (отдельный поток ГСЧ)', () => {
    const strip = (l: Lot) => ({ ...l, remarks: [] });
    const quiet = { cars, remarks, balance: { ...balance, remarks: { ...balance.remarks, hintChance: 0, goodHintChance: 0, falseAlarmChance: 0, noise: { min: 0, max: 0 } } } };
    for (let d = 0; d < 5; d++) {
      expect(generateLots(hall, d, 'remarks').map(strip)).toEqual(generateLots(hall, d, 'remarks', quiet).map(strip));
    }
  });

  it('скрытые проблемы подсказываются с шансом hintChance, и только «плохими» замечаниями', () => {
    const bad = all.filter(isBad);
    expect(bad.length).toBeGreaterThan(100);
    const hinted = bad.filter((l) => kinds(l, 'hidden_bad').length > 0).length / bad.length;
    expect(hinted).toBeGreaterThan(balance.remarks.hintChance - 0.1);
    expect(hinted).toBeLessThan(balance.remarks.hintChance + 0.1);
    for (const l of bad) expect(kinds(l, 'hidden_bad').length).toBeLessThanOrEqual(1);
    for (const l of bad) expect(kinds(l, 'hidden_good'), l.id).toEqual([]);
  });

  it('«хорошие» замечания только у машин лучше оценки', () => {
    const good = all.filter(isGood);
    expect(good.length).toBeGreaterThan(20);
    for (const l of all.filter((x) => !isGood(x))) expect(kinds(l, 'hidden_good'), l.id).toEqual([]);
    const hinted = good.filter((l) => kinds(l, 'hidden_good').length > 0).length / good.length;
    expect(Math.abs(hinted - balance.remarks.goodHintChance)).toBeLessThan(0.2);
  });

  it('у чистых машин бывает ложная тревога, но редко', () => {
    const clean = all.filter((l) => !isBad(l) && !isGood(l));
    const false_ = clean.filter((l) => kinds(l, 'hidden_bad').length > 0).length / clean.length;
    expect(false_).toBeGreaterThan(0);
    expect(false_).toBeLessThan(balance.remarks.falseAlarmChance + 0.04);
  });

  it('нейтральных замечаний не больше noise.max', () => {
    for (const l of all) expect(kinds(l, 'any').length).toBeLessThanOrEqual(balance.remarks.noise.max);
  });

  it('у каждого замечания есть оба текста', () => {
    for (const r of remarks) expect([r.textKey, r.jaKey].every((k) => k.startsWith('remark.'))).toBe(true);
  });
});
