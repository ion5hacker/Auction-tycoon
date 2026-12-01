import { auctions, balance, carriers, currencies, ranks } from '../../data';
import type { HelpTable } from '../../schemas/help';
import { t } from '../../i18n';
import { formatNumber, formatPercent, formatYen } from '../../i18n/format';
import { requirementText } from '../requirements';

export interface TableData {
  head: string[];
  rows: string[][];
}

const DEFECT_TYPES = Object.keys(balance.lots.defects.typeWeights);
const times = (m: number): string => `×${formatNumber(Math.round(m * 100) / 100)}`;
const signed = (share: number, digits = 0): string => (share > 0 ? '+' : '') + formatPercent(share, digits);

/** A help table built from the game data: the numbers are the game's own, so the notes never drift from it. */
export function helpTable(name: HelpTable): TableData {
  switch (name) {
    case 'defectCodes':
      return { head: [t('help.col.code'), t('help.col.meaning')], rows: DEFECT_TYPES.map((c) => [`${c}1–${c}3`, t(`defect.${c}`)]) };
    case 'defectCounts':
      return {
        head: [t('help.col.grade'), t('help.col.defects')],
        rows: balance.lots.gradeOrder.map((g) => {
          const n = balance.lots.defects.countByGrade[g]!;
          return [g, n.min === n.max ? String(n.min) : `${n.min}–${n.max}`];
        }),
      };
    case 'grades': {
      const four = balance.market.gradeMultiplier['4'] ?? 1;
      return {
        head: [t('help.col.grade'), t('help.col.mult'), t('help.col.vsFour')],
        rows: balance.lots.gradeOrder.map((g) => {
          const m = balance.market.gradeMultiplier[g]!;
          return [g, times(m), m === four ? t('help.none') : signed(m / four - 1)];
        }),
      };
    }
    case 'interior':
      return { head: [t('help.col.interior'), t('help.col.mult')], rows: Object.entries(balance.market.interiorMultiplier).map(([g, m]) => [g, times(m)]) };
    case 'halls':
      return {
        head: [t('help.col.hall'), t('help.col.rank'), t('help.col.days'), t('help.col.fee')],
        rows: auctions.map((h) => [
          t(h.nameKey),
          String(h.requires.rank ?? 1),
          h.weekdays.map((d) => t(`weekday.short.${d}`)).join(' '),
          h.membershipFee ? formatYen(h.membershipFee) : t('help.none'),
        ]),
      };
    case 'ranks':
      return {
        head: [t('help.col.rank'), t('help.col.needs')],
        rows: ranks.map((r) => [`${r.rank}. ${t(r.nameKey)}`, requirementText(r.requires) || t('help.none')]),
      };
    case 'carriers':
      return {
        head: [t('help.col.carrier'), t('help.col.freight'), t('help.col.time'), t('help.col.risk')],
        rows: carriers.map((c) => [t(c.nameKey), times(c.freightMult), times(c.timeMult), formatPercent(c.damageRisk)]),
      };
    case 'trust':
      return {
        head: [t('help.col.trust'), t('help.col.budget'), t('help.col.opening'), t('help.col.pay')],
        rows: balance.trust.levels.map((l) => [String(l.min), signed(l.budgetMult - 1), signed(l.openingBonus, 1), times(l.payDelayMult)]),
      };
    case 'currencies':
      return {
        head: [t('help.col.currency'), t('help.col.rate'), t('help.col.swing')],
        rows: currencies.filter((c) => c.id !== 'JPY').map((c) => [`${t(c.nameKey)} (${c.id})`, formatNumber(c.baseRate), `±${formatPercent(c.volatility)}`]),
      };
  }
}

/** Numbers the note texts quote ({trust}, {premium}, {commission}): taken from the data, like the tables. */
export const helpVars = (): Record<string, string | number> => ({
  trust: balance.trust.gainPerSale,
  premium: formatPercent(balance.board.premium),
  commission: formatPercent(balance.intermediaryCommissionRate),
  satStep: formatPercent(balance.market.saturation.step, 1),
  satMax: formatPercent(1 - balance.market.saturation.floor),
  satDecay: formatPercent(balance.market.saturation.decayPerDay),
  insRate: formatPercent(balance.insurance.rate, 1),
  holdDays: balance.customs.holdDays,
  fine: formatPercent(balance.customs.fineShare),
  comfort: balance.staff.burnout.comfortLotsPerDay,
  recovery: balance.staff.burnout.recoveryPerDay,
  tired: balance.staff.burnout.tiredAt,
  quit: balance.staff.burnout.quitAt,
  restDays: balance.staff.burnout.restDays,
});
