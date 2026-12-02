import { useMemo } from 'preact/hooks';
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
import { HallBanner } from './HallBanner';
import { Filters } from './Filters';
import { LotCard } from './LotCard';
import { LotSheet } from './LotSheet';
import { ActiveAuctions } from './ActiveAuctions';
import { BatchOrder, pickable, queueRoom } from './BatchOrder';
import { bidderCapacity } from '../../core/staff/effects';
import { gameDay } from '../../core/day';

export function AuctionScreen() {
  const day = useGame((s) => gameDay(s.game));
  const seed = useGame((s) => s.game.seed);
  const { filter, selectedLotId, select, hallId, batch, toggleBatch, pick, ahead, setAhead } = useAuctionUi();
  const game = useGame((s) => s.game);
  const hall = auctionById.get(hallId) ?? auctions[0]!;
  const joined = game.halls.joined.includes(hall.id);
  const kept = useGame((s) => {
    // A lot from a previous day stays reachable while its auction or negotiation is still open.
    const b = s.game.bidding;
    if (!selectedLotId) return undefined;
    return b.sessions.find((x) => x.lot.id === selectedLotId)?.lot ?? b.results[selectedLotId]?.negotiation?.lot;
  });

  // Next auction of the hall: its lots can be given to the bidder in advance (live bidding only on the day itself).
  const nextDay = day + 1 + daysUntilAuction(hall, day + 1);
  const canAhead = joined && hall.mode === 'live' && bidderCapacity(game) > 0 && nextDay - day <= balance.bidder.daysAhead;
  const viewAhead = ahead && canAhead;
  const viewDay = viewAhead ? nextDay : day;
  const lots = useMemo(() => generateLots(hall, viewDay, seed), [hall, viewDay, seed]);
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
      <HallBanner hallId={hall.id} name={t(hall.nameKey)} />
      <div class="panel hall-head">
        <h2 class="hall-name">{t(hall.nameKey)}</h2>
        <p>{t('auction.today', { day: day + 1, weekday: t(`weekday.${weekdayOfDay(day)}`) })}</p>
      </div>
      <ActiveAuctions />
      {viewAhead ? (
        <div class="panel" data-testid="ahead-note">
          <p class="live-note">{t('auction.ahead.note', { day: nextDay + 1, weekday: t(`weekday.${weekdayOfDay(nextDay)}`) })}</p>
          <button class="btn small" data-testid="ahead-back" onClick={() => setAhead(false)}>{t('auction.ahead.back')}</button>
        </div>
      ) : (
        canAhead && (
          <button class="btn" data-testid="ahead-show" onClick={() => setAhead(true)}>
            {t('auction.ahead.show', { day: nextDay + 1, weekday: t(`weekday.${weekdayOfDay(nextDay)}`) })}
          </button>
        )
      )}
      {!joined ? (
        <JoinHall hallId={hall.id} />
      ) : !viewAhead && hallClosed(game, hall.id) ? (
        <div class="panel" data-testid="hall-closed">{t('hall.closedNow')}</div>
      ) : !isAuctionDay(hall, viewDay) ? (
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
