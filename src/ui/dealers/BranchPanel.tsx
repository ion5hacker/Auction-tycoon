import { branchRentPerDay } from '../../core/branches/info';
import { buyBlock } from '../../core/systems/branches';
import { branches, countryById } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';
import { requirementText } from '../requirements';

/** Own branches in dealer countries: price, rent, what they give, open / close. */
export function BranchPanel() {
  const game = useGame((s) => s.game);
  const open = useGame((s) => s.openBranch);
  const close = useGame((s) => s.closeBranch);
  const rent = branchRentPerDay(game);
  return (
    <div class="panel" data-testid="branches">
      <span class="lot-title">{t('branch.title')}</span>
      <p class="live-note">{t('branch.hint')}</p>
      {rent > 0 && <p class="live-note" data-testid="branch-rent">{t('branch.rent.total', { amount: formatYen(rent) })}</p>}
      {branches.map((b) => {
        const owned = game.branches.owned.includes(b.id);
        const block = buyBlock(game, b.id);
        const country = countryById.get(b.countryId)!;
        return (
          <div key={b.id} class="staff-row" data-owned={owned} data-testid={`branch-${b.id}`}>
            <span class="lot-title">{t(b.nameKey)}</span>
            <span class="lot-sub">{t(b.descKey)}</span>
            <span class="lot-sub">{t('branch.cost', { cost: formatYen(b.buyCost), rent: formatYen(b.rentPerDay) })}</span>
            {owned ? (
              <button class="btn small" data-testid={`branch-close-${b.id}`} onClick={() => close(b.id)}>{t('branch.close')}</button>
            ) : (
              <button class="bid-btn small" data-testid={`branch-open-${b.id}`} disabled={block !== null} onClick={() => open(b.id)}>
                {block === null ? t('branch.open') : t(`branch.blocked.${block}`)}
              </button>
            )}
            {!owned && block === 'locked' && <span class="lot-sub" data-testid={`branch-need-${b.id}`}>{t('requires.need', { need: [requirementText(country.requires), requirementText(b.requires)].filter(Boolean).join(', ') })}</span>}
          </div>
        );
      })}
    </div>
  );
}
