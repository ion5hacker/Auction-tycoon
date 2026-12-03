import { useState } from 'preact/hooks';
import { forecast, weekReport } from '../../core/finance/report';
import { accreditationSuspended, bankRoom, overdueDays, totalDebt } from '../../core/loans/info';
import { repayBlock, takeBlock } from '../../core/systems/loans';
import { balance, bankById, banks, dealerById } from '../../data';
import { t } from '../../i18n';
import { formatDuration, formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';
import { requirementText } from '../requirements';
import { AmountStepper } from '../auction/AmountStepper';
import { useClockTick } from '../useClockTick';
import { UpkeepForecast } from './UpkeepForecast';

const STEP = balance.loans.step;
const ROWS = ['purchases', 'freight', 'salaries', 'office', 'interest', 'storage', 'revenue', 'net'] as const;

/** Finance: 7-day report, tomorrow's obligations, loans and banks. */
export function FinancePanel() {
  const game = useGame((s) => s.game);
  const take = useGame((s) => s.takeLoan);
  const repay = useGame((s) => s.repayLoan);
  const [amount, setAmount] = useState(1_000_000);
  useClockTick(game.receivables.length > 0);
  const week = weekReport(game);
  const f = forecast(game);
  const sign = (k: (typeof ROWS)[number]) => (k === 'revenue' || k === 'net' ? week[k] : -week[k]);
  return (
    <div class="panel" data-testid="finance">
      <h2 class="section-title">{t('finance.title')} · {t('finance.week')}</h2>
      <dl class="summary-rows">
        {ROWS.map((k) => (
          <div key={k} class="summary-row" data-sign={sign(k) < 0 ? 'neg' : sign(k) > 0 ? 'pos' : 'zero'}>
            <dt>{t(`summary.${k}`)}</dt>
            <dd data-testid={`week-${k}`}>{formatYen(sign(k))}</dd>
          </div>
        ))}
      </dl>
      <UpkeepForecast detail />
      <h3 class="limit-title">{t('finance.forecast.title')}</h3>
      <p class="live-note" data-testid="forecast-row">{t('finance.forecast.row', { salaries: formatYen(f.salaries), rent: formatYen(f.rent), interest: formatYen(f.interest) })}</p>
      <p class="live-leader" data-leader={f.covered ? 'player' : ''} data-testid="forecast">
        {f.covered ? t('finance.forecast.ok', { total: formatYen(f.total) }) : t('finance.forecast.short', { amount: formatYen(f.shortfall), total: formatYen(f.total) })}
      </p>
      {accreditationSuspended(game) && <p class="live-note" data-sign="neg" data-testid="suspended-note">{t('finance.suspended')}</p>}

      {game.receivables.length > 0 && (
        <>
          <h3 class="limit-title">{t('finance.receivables.title')}</h3>
          {game.receivables.map((r) => (
            <p key={r.carId} class="live-note" data-testid={`receivable-${r.carId}`}>
              {t('finance.receivable', { amount: formatYen(r.amount), dealer: t(dealerById.get(r.dealerId)!.nameKey), time: formatDuration(Math.max(0, r.dueAtMs - game.clock.gameMs)) })}
            </p>
          ))}
        </>
      )}
      <p class="lot-title" data-testid="debt">{totalDebt(game) > 0 ? t('finance.debt', { amount: formatYen(totalDebt(game)) }) : t('finance.nodebt')}</p>
      {game.loans.items.map((l) => {
        const late = overdueDays(game, l);
        const part = Math.min(STEP, l.principal);
        return (
          <div key={l.id} class="staff-row" data-testid={`loan-${l.id}`}>
            <span class="lot-title">{t('loan.item', { bank: t(bankById.get(l.bankId)!.nameKey), amount: formatYen(l.principal), due: l.dueDay + 1 })}</span>
            {late > 0 && <span class="lot-sub" data-sign="neg">{t('loan.overdue', { days: late })}</span>}
            <button class="btn" data-testid={`repay-part-${l.id}`} disabled={repayBlock(game, l.id, part) !== null} onClick={() => repay(l.id, part)}>
              {t('loan.repay', { amount: formatYen(part) })}
            </button>
            <button class="bid-btn small" data-testid={`repay-all-${l.id}`} disabled={repayBlock(game, l.id, l.principal) !== null} onClick={() => repay(l.id, l.principal)}>
              {t('loan.repay.all', { amount: formatYen(l.principal) })}
            </button>
          </div>
        );
      })}

      <h3 class="limit-title">{t('loan.take.title')}</h3>
      <AmountStepper value={amount} step={STEP} min={STEP} onChange={setAmount} />
      {banks.map((b) => {
        const block = takeBlock(game, b.id, amount);
        return (
          <div key={b.id} class="staff-row" data-testid={`bank-${b.id}`}>
            <span class="lot-title">{t(b.nameKey)}</span>
            <span class="lot-sub">{t('loan.bank', { rate: t('percent.value', { value: +(b.interestPerDay * 100).toFixed(1) }), term: b.termDays, room: formatYen(bankRoom(b, game)) })}</span>
            <button class="bid-btn small" data-testid={`take-${b.id}`} disabled={block !== null} onClick={() => take(b.id, amount)}>
              {block === null ? t('loan.take', { amount: formatYen(amount) }) : t(`loan.blocked.${block === 'unknown' ? 'locked' : block}`)}
            </button>
            {block === 'locked' && <span class="lot-sub" data-testid={`need-${b.id}`}>{t('requires.need', { need: requirementText(b.requires) })}</span>}
          </div>
        );
      })}
    </div>
  );
}
