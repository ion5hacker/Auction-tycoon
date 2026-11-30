import { meetsRequires } from '../../core/requires';
import { auctionById } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';
import { requirementText } from '../requirements';

/** A hall the player has not joined: what it needs, the fee, and the button. */
export function JoinHall({ hallId }: { hallId: string }) {
  const game = useGame((s) => s.game);
  const join = useGame((s) => s.joinHall);
  const hall = auctionById.get(hallId)!;
  const open = meetsRequires(game, hall.requires);
  const affordable = game.money >= hall.membershipFee;
  return (
    <div class="panel" data-testid="join-hall">
      <p>{t('hall.fee', { amount: formatYen(hall.membershipFee) })}</p>
      {!open && <p class="live-note" data-testid="join-need">{t('hall.need', { need: requirementText(hall.requires) })}</p>}
      <button class="bid-btn" disabled={!open || !affordable} data-testid="join-btn" onClick={() => join(hall.id)}>{t('hall.join')}</button>
      {open && !affordable && <p class="live-note">{t('hall.noMoney')}</p>}
    </div>
  );
}
