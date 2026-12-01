import { bidStatus } from '../../core/bidding/cost';
import type { LiveSession } from '../../core/bidding/types';
import { carById } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useAuctionUi } from '../../store/auctionUi';
import { useGame } from '../../store/gameStore';
import { leaderLabel } from './leader';
import { useLiveTick } from './useLiveTick';

function ActiveCard({ s }: { s: LiveSession }) {
  const game = useGame((st) => st.game);
  const placeBid = useGame((st) => st.placeBid);
  const dropBid = useGame((st) => st.dropBid);
  const rejoinBid = useGame((st) => st.rejoinBid);
  const select = useAuctionUi((st) => st.select);
  const { amount, blocked } = bidStatus(game, s.lot.id);
  const left = Math.max(0, Math.ceil((s.endsAtMs - game.clock.gameMs) / 1000));
  const model = carById.get(s.lot.modelId);
  return (
    <div class={`active-card${s.leader === 'player' ? ' active-leading' : ''}`} data-testid={`active-${s.lot.id}`}>
      <div class="active-head">
        <span class="lot-title">{t('auction.lot.number', { n: s.lot.number })} · {model ? t(model.nameKey) : ''}</span>
        <span class={left <= 3 ? 'live-timer urgent' : 'live-timer'}>{t('bidding.timer', { sec: left })}</span>
      </div>
      <p class="active-line">
        <b class="active-price">{formatYen(s.price)}</b> · {leaderLabel(s.leader)}
      </p>
      {s.autoBid && <p class="live-note">{t('bidder.live', { amount: formatYen(s.autoBid.limit) })}</p>}
      {s.dropped && <p class="live-note">{t('active.dropped')}</p>}
      <div class="active-actions">
        {!s.dropped && (
          <button class="bid-btn small" data-testid="active-bid" disabled={blocked !== null} onClick={() => placeBid(s.lot.id)}>
            {t('bidding.bid', { amount: formatYen(amount) })}
          </button>
        )}
        <button class="btn small" data-testid="active-watch" onClick={() => select(s.lot.id)}>{t('active.watch')}</button>
        {s.dropped ? (
          <button class="btn small" data-testid="active-rejoin" onClick={() => rejoinBid(s.lot.id)}>{t('active.rejoin')}</button>
        ) : (
          <button class="btn small" data-testid="active-drop" onClick={() => dropBid(s.lot.id)}>{t('active.drop')}</button>
        )}
      </div>
    </div>
  );
}

/** All running auctions at once: price, timer, leader, and quick bid / watch / drop for each. */
export function ActiveAuctions() {
  useLiveTick();
  const sessions = useGame((s) => s.game.bidding.sessions);
  if (sessions.length === 0) return null;
  return (
    <div class="panel active" data-testid="active">
      <h3 class="limit-title">{t('active.title', { count: sessions.length })}</h3>
      {sessions.map((s) => (
        <ActiveCard key={s.lot.id} s={s} />
      ))}
    </div>
  );
}
