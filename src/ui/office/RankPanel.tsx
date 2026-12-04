import { ranks } from '../../data';
import { t } from '../../i18n';
import { useGame } from '../../store/gameStore';
import { requirementText } from '../requirements';

/** The company rank and what the next one needs. */
export function RankPanel() {
  const rank = useGame((s) => s.game.rank);
  const reputation = useGame((s) => s.game.reputation);
  const cur = ranks[rank - 1]!;
  const next = ranks[rank];
  return (
    <div class="panel" data-testid="rank-panel">
      <span class="lot-title" data-testid="rank-title">{t('rank.title', { rank, name: t(cur.nameKey) })}</span>
      <p class="live-note" data-testid="rank-next">
        {next ? t('rank.next', { rank: next.rank, name: t(next.nameKey), need: requirementText(next.requires) }) : t('rank.max')}
      </p>
      {reputation > 0 && <p class="live-note" data-testid="rank-reputation">{t('rank.reputation', { count: reputation })}</p>}
    </div>
  );
}
