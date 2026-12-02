import { useState } from 'preact/hooks';
import { legacyGoals } from '../core/achievements/progress';
import { t } from '../i18n';
import { formatYen } from '../i18n/format';
import { useGame } from '../store/gameStore';
import { SavesPanel } from './office/SavesPanel';

/**
 * Bankruptcy: the loan is overdue and the debt is bigger than everything the company owns. The game is frozen;
 * the player sees how far they got and starts over (asked once more), or restores a saved copy.
 */
export function BankruptcyScreen() {
  const game = useGame((s) => s.game);
  const newGame = useGame((s) => s.newGame);
  const [asking, setAsking] = useState(false);
  const b = game.bankruptcy!;
  const legacy = legacyGoals();
  return (
    <main class="screen bankruptcy" data-testid="bankruptcy">
      <div class="panel">
        <h2 class="sheet-title">{t('bankrupt.title')}</h2>
        <p class="live-note">{t('bankrupt.text', { debt: formatYen(b.debt) })}</p>
        <p class="live-note" data-testid="bankrupt-summary">
          {t('bankrupt.summary', {
            days: b.day + 1,
            deals: game.sales.stats.deals,
            profit: formatYen(game.sales.stats.profit),
            rank: game.rank,
            legacy: legacy.filter((a) => game.achievements.done.includes(a.id)).length,
            total: legacy.length,
          })}
        </p>
        {game.achievements.best && <p class="live-note">{t('bankrupt.best', { profit: formatYen(game.achievements.best.profit) })}</p>}
        <p class="live-leader">{t('bankrupt.gen')}</p>
        {asking ? (
          <div data-testid="bankrupt-ask">
            <p class="live-note">{t('bankrupt.ask')}</p>
            <button class="bid-btn small" data-testid="bankrupt-yes" onClick={newGame}>{t('bankrupt.yes')}</button>
            <button class="btn small" data-testid="bankrupt-no" onClick={() => setAsking(false)}>{t('bankrupt.no')}</button>
          </div>
        ) : (
          <button class="bid-btn" data-testid="bankrupt-new" onClick={() => setAsking(true)}>{t('bankrupt.new')}</button>
        )}
      </div>
      <SavesPanel />
    </main>
  );
}
