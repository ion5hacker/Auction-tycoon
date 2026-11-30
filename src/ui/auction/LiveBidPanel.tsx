import { bidStatus, purchaseCost } from '../../core/bidding/cost';
import type { Lot } from '../../core/lots/types';
import { accreditationSuspended } from '../../core/loans/info';
import { rivalIdOf } from '../../core/bidding/npc';
import { auctionById, rivalById } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';
import { TenderPanel } from './TenderPanel';
import { LimitControl } from './LimitControl';
import { NegotiationPanel } from './NegotiationPanel';
import { useLiveTick } from './useLiveTick';



function leaderLabel(leader: string | null): string {
  if (leader === null) return t('bidding.leader.none');
  if (leader === 'player') return t('bidding.leader.you');
  const rid = rivalIdOf(leader);
  if (rid && rivalById.has(rid)) return t('bidding.leader.rival', { name: t(rivalById.get(rid)!.nameKey) });
  return t('bidding.leader.buyer', { n: leader.replace('npc', '') });
}

/** Live bidding block of the auction sheet: enter, price, timer, bid button, result. */
export function LiveBidPanel({ lot }: { lot: Lot }) {
  const hall = auctionById.get(lot.hallId)!;
  useLiveTick();
  const game = useGame((s) => s.game);
  const startBid = useGame((s) => s.startBid);
  const placeBid = useGame((s) => s.placeBid);
  const session = game.bidding.session;
  const result = game.bidding.results[lot.id];

  if (session && session.lot.id === lot.id) {
    const { amount, blocked } = bidStatus(game);
    const left = Math.max(0, Math.ceil((session.endsAtMs - game.clock.gameMs) / 1000));
    return (
      <>
      <div class="panel live" data-testid="live">
        <p class="live-label">{session.leader === null ? t('bidding.start') : t('bidding.price')}</p>
        <p class="live-price" data-testid="price">{formatYen(session.price)}</p>
        <p class={left <= 3 ? 'live-timer urgent' : 'live-timer'} data-testid="timer">{t('bidding.timer', { sec: left })}</p>
        <p class="live-leader" data-leader={session.leader ?? ''}>
          {leaderLabel(session.leader)} · {t('bidding.bids', { count: session.bids })}
        </p>
        <button class="bid-btn" disabled={blocked !== null} onClick={placeBid} data-testid="bid">
          {t('bidding.bid', { amount: formatYen(amount) })}
        </button>
        <p class="live-note">
          {blocked && blocked !== 'no_session' ? t(`bidding.blocked.${blocked}`) : t('bidding.cost', { amount: formatYen(purchaseCost(amount, session.costs)) })}
        </p>
      </div>
      <LimitControl lot={lot} mode="live" />
      </>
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
  if (session) return <div class="panel" data-testid="busy">{t('bidding.busy')}</div>;
  if (accreditationSuspended(game)) return <div class="panel" data-testid="suspended">{t('finance.suspended')}</div>;

  return (
    <>
      <button class="bid-btn" onClick={() => startBid(lot, hall)} data-testid="enter">
        {t('bidding.enter')}
      </button>
      <LimitControl lot={lot} mode="enter" />
    </>
  );
}
