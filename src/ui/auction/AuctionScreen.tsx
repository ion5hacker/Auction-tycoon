import { useMemo } from 'preact/hooks';
import { dayOf } from '../../core/clock';
import { daysUntilAuction, generateLots, isAuctionDay, weekdayOfDay } from '../../core/lots/generate';
import { filterLots } from '../../core/lots/filter';
import { hallClosed } from '../../core/worldEvents/info';
import { auctionById, auctions, balance } from '../../data';
import { t } from '../../i18n';
import { useAuctionUi } from '../../store/auctionUi';
import { useGame } from '../../store/gameStore';
import { NewsPanel } from '../NewsPanel';
import { JoinHall } from './JoinHall';
import { HallPicker } from './HallPicker';
import { Filters } from './Filters';
import { LotCard } from './LotCard';
import { LotSheet } from './LotSheet';
import { ActiveAuctions } from './ActiveAuctions';
import { BatchOrder, pickable, queueRoom } from './BatchOrder';
import { bidderCapacity } from '../../core/staff/effects';

const DAY_MS = balance.dayLengthMinutes * 60_000;

export function AuctionScreen() {
  const day = useGame((s) => dayOf(s.game.clock.gameMs, DAY_MS));
  const seed = useGame((s) => s.game.seed);
  const { filter, selectedLotId, select, hallId, batch, toggleBatch, pick } = useAuctionUi();
  const game = useGame((s) => s.game);
  const hall = auctionById.get(hallId) ?? auctions[0]!;
  const joined = game.halls.joined.includes(hall.id);
  const kept = useGame((s) => {
    // A lot from a previous day stays reachable while its auction or negotiation is still open.
    const b = s.game.bidding;
    if (!selectedLotId) return undefined;
    return b.sessions.find((x) => x.lot.id === selectedLotId)?.lot ?? b.results[selectedLotId]?.negotiation?.lot;
  });

  const lots = useMemo(() => generateLots(hall, day, seed), [hall, day, seed]);
  const shown = useMemo(() => filterLots(lots, filter), [lots, filter]);
  const selected = lots.find((l) => l.id === selectedLotId) ?? kept;

  if (selected) return <LotSheet lot={selected} onBack={() => select(null)} />;

  // Batch mode: a tap marks the lot for the bidder instead of opening its sheet.
  const canPick = (l: (typeof lots)[number]) => pickable(game, l, hall) && (batch?.length ?? 0) < queueRoom(game);
  const onCard = (id: string) => {
    if (!batch) return select(id);
    const l = lots.find((x) => x.id === id);
    if (l && (batch.includes(id) || canPick(l))) pick(id);
  };

  return (
    <section class="auction">
      <HallPicker />
      <NewsPanel />
      <div class="panel hall-head">
        <h2 class="hall-name">{t(hall.nameKey)}</h2>
        <p>{t('auction.today', { day: day + 1, weekday: t(`weekday.${weekdayOfDay(day)}`) })}</p>
      </div>
      <ActiveAuctions />
      {!joined ? (
        <JoinHall hallId={hall.id} />
      ) : hallClosed(game, hall.id) ? (
        <div class="panel" data-testid="hall-closed">{t('hall.closedNow')}</div>
      ) : !isAuctionDay(hall, day) ? (
        <div class="panel" data-testid="closed">
          {t('auction.closed', { when: t('auction.in', { count: daysUntilAuction(hall, day) }) })}
        </div>
      ) : (
        <>
          {hall.mode === 'live' && bidderCapacity(game) > 0 && !batch && (
            <button class="btn" data-testid="batch-start" onClick={toggleBatch}>{t('batch.start')}</button>
          )}
          <BatchOrder lots={lots} hall={hall} />
          <Filters />
          <p class="count" data-testid="count">{t('auction.lots.count', { count: shown.length })}</p>
          {shown.length === 0 ? (
            <div class="panel">{t('auction.empty.filtered')}</div>
          ) : (
            <div class="lot-list">
              {shown.map((l) => (
                <LotCard key={l.id} lot={l} onOpen={onCard} picked={batch ? batch.includes(l.id) : undefined} dim={batch !== null && !batch.includes(l.id) && !canPick(l)} />
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
