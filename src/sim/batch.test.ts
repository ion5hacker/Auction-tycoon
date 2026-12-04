import { describe, expect, it } from 'vitest';
import { perkPoints } from '../core/perks/info';
import { createInitialState } from '../core/state';
import { BATCH_VARIANTS, formatBatch, runBatch } from './batch';
import { SMART_STRATEGY } from './smart';
import { growPerks } from './smartPerks';

describe('пакет сидов', () => {
  it('вехи по каждому сиду: дни рангов, капитал на 30/60/100-й день и в конце; таблица — медиана и разброс', () => {
    const batch = runBatch(['a', 'b'], 12, [BATCH_VARIANTS[0]!]);
    expect(batch).toHaveLength(1);
    for (const m of batch[0]!.runs) {
      expect(m.rankDay).toHaveLength(5);
      expect(m.worth).toHaveLength(4);
      expect(m.deals).toBeGreaterThanOrEqual(0);
    }
    const text = formatBatch('test', batch);
    expect(text).toContain('novice');
    expect(text).toContain('rank 2..6 day');
  });
});

describe('перки и мебель умного бота', () => {
  it('тратит все очки, какие может, и ставит полезную мебель при запасе денег', () => {
    const s = { ...createInitialState('perks', 0), level: 6, money: 20_000_000 };
    const after = growPerks(s, SMART_STRATEGY);
    expect(after.perks.owned.length).toBeGreaterThan(0);
    expect(perkPoints(after)).toBeLessThan(2); // перк ценой 2 может не влезть в последнее очко
    expect(after.office.furniture).toContain('coffee_machine');
    expect(growPerks(s, { ...SMART_STRATEGY, perks: false })).toBe(s);
  });
});
