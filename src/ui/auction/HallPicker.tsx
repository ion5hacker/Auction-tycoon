import { auctions } from '../../data';
import { t } from '../../i18n';
import { useAuctionUi } from '../../store/auctionUi';
import { useGame } from '../../store/gameStore';

/** Hall tabs: every hall of the data; the ones not joined yet are marked. Hidden while there is a single hall. */
export function HallPicker() {
  const hallId = useAuctionUi((s) => s.hallId);
  const selectHall = useAuctionUi((s) => s.selectHall);
  const joined = useGame((s) => s.game.halls.joined);
  if (auctions.length < 2) return null;
  return (
    <div class="hall-tabs" role="tablist">
      {auctions.map((h) => (
        <button key={h.id} role="tab" class="btn small" aria-selected={h.id === hallId} data-testid={`hall-tab-${h.id}`} onClick={() => selectHall(h.id)}>
          {t(h.nameKey)}
          {!joined.includes(h.id) && ` ${t('hall.locked')}`}
        </button>
      ))}
    </div>
  );
}
