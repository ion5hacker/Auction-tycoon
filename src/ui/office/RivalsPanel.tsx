import { carById } from '../../data';
import { huntedModels, rivalRating, rivalsOpen } from '../../core/rivals/info';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';

/**
 * Rival rating: place, name and character, lots won (anywhere) and money spent, the head-to-head score
 * with the player and the wallet. Above it — the models rivals hunt because the player keeps buying them.
 */
export function RivalsPanel() {
  const game = useGame((s) => s.game);
  if (!rivalsOpen(game)) return <div class="panel" data-testid="rivals-empty">{t('rivals.none')}</div>;
  const hunted = huntedModels(game.rivals).map((m) => t(carById.get(m)?.nameKey ?? m));
  return (
    <div class="panel" data-testid="rivals">
      <span class="lot-title">{t('rivals.title')}</span>
      {hunted.length > 0 && <p class="live-note" data-testid="rivals-hunt">{t('rivals.hunt', { models: hunted.join(', ') })}</p>}
      {rivalRating(game).map(({ rival: r, stat }, i) => (
        <div key={r.id} data-testid={`rival-${r.id}`}>
          <p class="live-note">{t('rivals.place', { place: i + 1, name: t(r.nameKey) })} · {t(r.traitKey)}</p>
          <p class="live-leader" data-testid={`rival-score-${r.id}`}>{t('rivals.score', { wins: stat.wins, spent: formatYen(stat.spent) })}</p>
          <p class="live-note" data-testid={`rival-duel-${r.id}`}>{t('rivals.duel', { taken: stat.taken, beaten: stat.beaten })}</p>
          <p class="live-note" data-testid={`rival-budget-${r.id}`}>{t(stat.budget > 0 ? 'rivals.budget' : 'rivals.broke', { budget: formatYen(stat.budget) })}</p>
        </div>
      ))}
    </div>
  );
}
