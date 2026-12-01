import { dealerBoard, type Want } from '../../core/sales/board';
import { balance, carById, dealerById } from '../../data';
import { t } from '../../i18n';
import { formatPercent, formatYen } from '../../i18n/format';
import { useAuctionUi } from '../../store/auctionUi';
import { useGame } from '../../store/gameStore';

/** Today's "will buy" notes from the dealers of the open countries: no obligation, a hint of what sells and for how much. */
export function BoardPanel() {
  // A string key: the board changes once a game day, not on every tick.
  const key = useGame((s) => JSON.stringify(dealerBoard(s.game)));
  const board = JSON.parse(key) as Want[];
  const setTab = useGame((s) => s.setTab);
  const setFilter = useAuctionUi((s) => s.setFilter);
  const select = useAuctionUi((s) => s.select);
  if (board.length === 0) return <div class="panel" data-testid="board-empty">{t('board.empty')}</div>;
  /** Search the auction for this note: the model's maker, the grade and year from the note. */
  const search = (w: Want) => {
    setFilter({ makerId: carById.get(w.modelId)!.makerId, minGrade: w.minGrade, minYear: w.minYear, maxPrice: null });
    select(null);
    setTab('auction');
  };
  return (
    <>
      <p class="live-note">{t('board.hint', { pct: formatPercent(balance.board.premium) })}</p>
      {board.map((w) => (
        <div key={w.dealerId} class="panel" data-testid={`want-${w.dealerId}`}>
          <span class="price-ref-country">{t(dealerById.get(w.dealerId)!.nameKey)}</span>
          <p class="board-text">{t('board.want', { model: t(carById.get(w.modelId)!.nameKey), grade: w.minGrade, year: w.minYear })}</p>
          <p class="price-ref-range">{t('board.price', { amount: formatYen(w.price) })}</p>
          <button class="btn small" data-testid={`want-search-${w.dealerId}`} onClick={() => search(w)}>{t('board.search')}</button>
        </div>
      ))}
    </>
  );
}
