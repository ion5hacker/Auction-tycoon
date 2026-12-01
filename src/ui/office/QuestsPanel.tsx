import { quests } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';

/** Today's quests: what to do, progress and the reward. Nothing before the first deal. */
export function QuestsPanel() {
  const active = useGame((s) => s.game.quests.active);
  if (active.length === 0) return <div class="panel" data-testid="quests-empty">{t('quests.none')}</div>;
  return (
    <div class="panel" data-testid="quests">
      <span class="lot-title">{t('quests.title')}</span>
      {active.map((p) => {
        const q = quests.find((x) => x.id === p.id);
        if (!q) return null;
        return (
          <div key={q.id} data-testid={`quest-${q.id}`} data-done={p.done}>
            <p class="live-note">{t(q.nameKey)}</p>
            <div class="xp-bar" role="progressbar" aria-valuenow={p.progress} aria-valuemin={0} aria-valuemax={q.goal}>
              <div class="xp-fill" style={{ width: `${Math.round((p.progress / q.goal) * 20) * 5}%` }} />
            </div>
            <p class="live-leader" data-leader={p.done ? 'player' : undefined} data-testid={`quest-state-${q.id}`}>
              {p.done ? t('quests.done') : t('quests.progress', { n: p.progress, goal: q.goal, money: formatYen(q.reward.money), xp: q.reward.xp })}
            </p>
          </div>
        );
      })}
    </div>
  );
}
