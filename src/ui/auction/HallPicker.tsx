import { useState } from 'preact/hooks';
import { meetsRequires } from '../../core/requires';
import { auctions } from '../../data';
import { t } from '../../i18n';
import { useAuctionUi } from '../../store/auctionUi';
import { useGame } from '../../store/gameStore';

/**
 * Hall tabs. In view: halls you belong to, halls you may join now, and the selected one; halls still closed by rank
 * sit behind "More halls (N)" so ten tabs do not fill the screen. Hidden while there is a single hall.
 */
export function HallPicker() {
  const hallId = useAuctionUi((s) => s.hallId);
  const selectHall = useAuctionUi((s) => s.selectHall);
  const joined = useGame((s) => s.game.halls.joined);
  // A string key of the halls open by rank: the game state changes every tick, this list rarely.
  const openKey = useGame((s) => auctions.filter((h) => meetsRequires(s.game, h.requires)).map((h) => h.id).join());
  const [more, setMore] = useState(false);
  if (auctions.length < 2) return null;
  const open = openKey.split(',');
  const inView = (id: string) => joined.includes(id) || open.includes(id) || id === hallId;
  const hidden = auctions.filter((h) => !inView(h.id));
  const shown = more ? auctions : auctions.filter((h) => inView(h.id));
  return (
    <div class="hall-tabs" role="tablist">
      {shown.map((h) => (
        <button key={h.id} role="tab" class="btn small" aria-selected={h.id === hallId} data-testid={`hall-tab-${h.id}`} onClick={() => selectHall(h.id)}>
          {t(h.nameKey)}
          {!joined.includes(h.id) && ` ${t('hall.locked')}`}
        </button>
      ))}
      {hidden.length > 0 && (
        <button class="btn small hall-more" aria-expanded={more} data-testid="hall-more" onClick={() => setMore(!more)}>
          {more ? t('hall.less') : t('hall.more', { n: hidden.length })}
        </button>
      )}
    </div>
  );
}
