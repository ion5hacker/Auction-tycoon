import { bidStatus, purchaseCost, sessionFor } from '../../core/bidding/cost';
import type { Lot } from '../../core/lots/types';
import { accreditationSuspended } from '../../core/loans/info';
import { auctionById } from '../../data';
import { leaderLabel } from './leader';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';
import { TenderPanel } from './TenderPanel';
import { NegotiationPanel } from './NegotiationPanel';
import { useLiveTick } from './useLiveTick';
import { gameDay } from '../../core/day';

/** Live bidding block of the auction sheet: enter, price, timer, bid button, result. */
export function LiveBidPanel({ lot }: { lot: Lot }) {
  const hall = auctionById.get(lot.hallId)!;
  useLiveTick();
  const game = useGame((s) => s.game);
  const startBid = useGame((s) => s.startBid);
  const placeBid = useGame((s) => s.placeBid);
  const dropBid = useGame((s) => s.dropBid);
  const rejoinBid = useGame((s) => s.rejoinBid);
  const session = sessionFor(game, lot.id);
  const result = game.bidding.results[lot.id];

  if (session) {
    const { amount, blocked } = bidStatus(game, lot.id);
    const left = Math.max(0, Math.ceil((session.endsAtMs - game.clock.gameMs) / 1000));
    return (
      <div class="panel live" data-testid="live">
        <p class="live-label">{session.leader === null ? t('bidding.start') : t('bidding.price')}</p>
        <p class="live-price" data-testid="price">{formatYen(session.price)}</p>
        <p class={left <= 3 ? 'live-timer urgent' : 'live-timer'} data-testid="timer">{t('bidding.timer', { sec: left })}</p>
        <p class="live-leader" data-leader={session.leader ?? ''}>
          {leaderLabel(session.leader)} · {t('bidding.bids', { count: session.bids })}
        </p>
        {session.autoBid && <p class="live-note" data-testid="bidder-live">{t('bidder.live', { amount: formatYen(session.autoBid.limit) })}</p>}
        <button class="bid-btn" disabled={blocked !== null} onClick={() => placeBid(lot.id)} data-testid="bid">
          {t('bidding.bid', { amount: formatYen(amount) })}
        </button>
        <p class="live-note">
          {blocked && blocked !== 'no_session' ? t(`bidding.blocked.${blocked}`) : t('bidding.cost', { amount: formatYen(purchaseCost(amount, session.costs)) })}
        </p>
        {session.dropped ? (
          <button class="btn small" data-testid="rejoin" onClick={() => rejoinBid(lot.id)}>
            {t('bidding.rejoin')}
          </button>
        ) : (
          <button class="btn small" data-testid="drop" onClick={() => dropBid(lot.id)}>
            {t('bidding.drop')}
          </button>
        )}
      </div>
    );
  }

  if (result) {
    return (
      <>
        <div class={`panel result result-${result.status}`} data-testid="result">
          {t(`bidding.result.${result.status}`, { price: formatYen(result.price) })}
        </div>
        <NegotiationPanel lotId={lot.id} />
      </>
    );
  }

  if (hall.mode === 'tender') return <TenderPanel lot={lot} />;
  if (lot.day > gameDay(game)) return <div class="panel" data-testid="future">{t('bidding.future', { day: lot.day + 1 })}</div>;
  if (accreditationSuspended(game)) return <div class="panel" data-testid="suspended">{t('finance.suspended')}</div>;

  return (
    <button class="bid-btn" onClick={() => startBid(lot, hall)} data-testid="enter">
      {t('bidding.enter')}
    </button>
  );
}
