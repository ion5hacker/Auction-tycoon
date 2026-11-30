import { perkPoints } from '../../core/perks/info';
import { xpProgress } from '../../core/progression/xp';
import { perkBlock } from '../../core/systems/perks';
import { perks } from '../../data';
import { PERK_BRANCHES } from '../../schemas/perks';
import { t } from '../../i18n';
import { formatNumber } from '../../i18n/format';
import { useGame } from '../../store/gameStore';

/** Level, experience bar, free perk points and the three perk branches. */
export function PerksPanel() {
  const game = useGame((s) => s.game);
  const buy = useGame((s) => s.buyPerk);
  const { level, from, to } = xpProgress(game.xp);
  const pct = to === null ? 100 : Math.floor(((game.xp - from) / (to - from)) * 20) * 5;
  return (
    <div class="panel" data-testid="perks">
      <h2 class="section-title">{t('progress.title')}</h2>
      <p class="lot-title" data-testid="level">{t('progress.level', { level })}</p>
      <div class="xp-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div class="xp-fill" data-testid="xp-fill" style={{ width: `${pct}%` }} />
      </div>
      <p class="live-note" data-testid="xp">
        {to === null ? t('progress.xp.max', { xp: formatNumber(game.xp) }) : t('progress.xp', { xp: formatNumber(game.xp), to: formatNumber(to) })}
      </p>
      <p class="live-leader" data-leader="player" data-testid="points">{t('progress.points', { count: perkPoints(game) })}</p>
      {PERK_BRANCHES.map((branch) => (
        <div key={branch} data-testid={`branch-${branch}`}>
          <h3 class="limit-title">{t(`perk.branch.${branch}`)}</h3>
          {perks.filter((p) => p.branch === branch).map((p) => {
            const owned = game.perks.owned.includes(p.id);
            const block = perkBlock(game, p.id);
            return (
              <div key={p.id} class="staff-row perk-row" data-owned={owned} data-testid={`perk-${p.id}`}>
                <span class="lot-title">{t(p.nameKey)}</span>
                <span class="lot-sub">{t(p.descKey)}</span>
                <span class="lot-sub">{t('perk.cost', { cost: p.cost })}</span>
                <button class="bid-btn small" data-testid={`perk-buy-${p.id}`} disabled={block !== null} onClick={() => buy(p.id)}>
                  {owned ? t('perk.owned') : block === null || block === 'unknown' || block === 'owned' ? t('perk.buy') : t(`perk.blocked.${block}`)}
                </button>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
