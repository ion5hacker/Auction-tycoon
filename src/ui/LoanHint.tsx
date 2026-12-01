import { borrowable } from '../core/loans/info';
import { t } from '../i18n';
import { formatYen } from '../i18n/format';
import { useGame } from '../store/gameStore';
import { useNav } from '../store/navStore';

/**
 * Not enough money for a payment: how much is missing and, if a bank would lend it, a button straight to
 * Finance & loans. Otherwise — a hint to sell another car. Keeps a player who spent everything on cars from getting stuck.
 */
export function LoanHint({ need, testId }: { need: number; testId: string }) {
  const money = useGame((s) => s.game.money);
  const room = useGame((s) => borrowable(s.game));
  if (money >= need) return null;
  const short = need - money;
  const open = () => {
    useGame.getState().setTab('office');
    useNav.getState().open('office', 'finance');
  };
  return (
    <div class="loan-hint" data-testid={testId}>
      <p class="live-note">{room >= short ? t('loanHint.borrow', { short: formatYen(short), room: formatYen(room) }) : t('loanHint.sell', { short: formatYen(short) })}</p>
      {room >= short && (
        <button class="btn small" data-testid={`${testId}-open`} onClick={open}>
          {t('loanHint.open')}
        </button>
      )}
    </div>
  );
}
