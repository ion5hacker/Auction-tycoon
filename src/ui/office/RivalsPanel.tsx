import { rivals } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';

/** Rivals who have taken lots from the player: name, character and the score. Hidden until the first one. */
export function RivalsPanel() {
  const stats = useGame((s) => s.game.rivals);
  const met = rivals.filter((r) => stats[r.id]);
  if (met.length === 0) return <div class="panel" data-testid="rivals-empty">{t('rivals.none')}</div>;
  return (
    <div class="panel" data-testid="rivals">
      <span class="lot-title">{t('rivals.title')}</span>
      {met.map((r) => (
        <div key={r.id} data-testid={`rival-${r.id}`}>
          <p class="live-note">{t(r.nameKey)} · {t(r.traitKey)}</p>
          <p class="live-leader" data-testid={`rival-score-${r.id}`}>{t('rivals.score', { wins: stats[r.id]!.wins, spent: formatYen(stats[r.id]!.spent) })}</p>
        </div>
      ))}
    </div>
  );
}
