import { meetsRequires } from '../../core/requires';
import { RepairPanel } from '../garage/RepairPanel';
import { carById, countries, dealers } from '../../data';
import { t } from '../../i18n';
import { useGame } from '../../store/gameStore';
import { CarRow } from '../garage/CarRow';
import { StorageNote } from '../garage/StorageNote';
import { SeizedNotice } from '../garage/SeizedNotice';
import { Hub } from '../Hub';
import { requirementText } from '../requirements';
import { BranchPanel } from './BranchPanel';
import { BoardPanel } from './BoardPanel';
import { dealerBoard, lotMatches } from '../../core/sales/board';
import { balance } from '../../data';
import { formatPercent } from '../../i18n/format';
import { DealerCard } from './DealerCard';
import { bestDealer } from '../../core/crew/value';
import { dealerVanished } from '../../core/worldEvents/info';
import { FxPanel } from './FxPanel';
import { SalePanel } from './SalePanel';
import { KeepButton } from './KeepButton';

/** Dealers of the open countries, and the countries still closed with what they need. */
function DealerList() {
  const game = useGame((s) => s.game);
  const openCountries = countries.filter((c) => meetsRequires(game, c.requires));
  const shown = dealers.filter((d) => openCountries.some((c) => c.id === d.countryId));
  return (
    <>
      {shown.map((dealer) => (
        <DealerCard key={dealer.id} dealer={dealer} testId={shown[0] === dealer ? 'dealer-card' : `dealer-${dealer.id}`} />
      ))}
      {countries.filter((c) => !meetsRequires(game, c.requires)).map((c) => (
        <p key={c.id} class="live-note" data-testid={`closed-${c.id}`}>{t('dealers.closed', { country: t(c.nameKey), need: requirementText(c.requires) })}</p>
      ))}
    </>
  );
}

/** Cars that have arrived: show them to the dealer of their country and haggle. The main job of this tab. */
function CarsForSale() {
  const game = useGame((s) => s.game);
  const openSale = useGame((s) => s.openSale);
  const arrived = game.garage.filter((c) => c.status === 'arrived');
  const board = dealerBoard(game);
  if (arrived.length === 0) return <div class="panel" data-testid="dealers-empty">{t('dealers.noCars')}</div>;
  return (
    <>
      <h2 class="section-title">{t('dealers.cars.title')}</h2>
      {arrived.map((c) => {
        // The dealers of the country: the recommended one first (pays most, counting trust and liked class).
        const best = c.shipment ? bestDealer(game, c.shipment.countryId, c.lot.modelId) : null;
        const local = dealers.filter((d) => d.countryId === c.shipment?.countryId && !dealerVanished(game, d.id));
        const ordered = best ? [best, ...local.filter((d) => d.id !== best.id)] : local;
        const cls = carById.get(c.lot.modelId)?.class;
        const fits = local.find((d) => board.some((w) => w.dealerId === d.id && lotMatches(c.lot, w)));
        return (
          <CarRow key={c.id} lot={c.lot} testId={`sellable-${c.id}`}>
            <StorageNote car={c} />
            {fits && (
              <p class="live-leader" data-leader="player" data-testid={`fits-notice-${c.id}`}>
                {t('board.fitsDealer', { pct: formatPercent(balance.board.premium), dealer: t(fits.nameKey) })}
              </p>
            )}
            {!c.seized && !game.sales.offers[c.id] && <RepairPanel car={c} kind="damage" />}
            {c.seized ? (
              <SeizedNotice car={c} />
            ) : c.repair ? null : game.sales.offers[c.id] ? (
              <SalePanel car={c} />
            ) : (
              <>
                {ordered.map((d, i) => (
                  <button
                    key={d.id}
                    class={i === 0 ? 'bid-btn small' : 'btn small'}
                    data-testid={i === 0 ? `sale-open-${c.id}` : `sale-open-${c.id}-${d.id}`}
                    data-dealer={d.id}
                    onClick={() => openSale(c.id, d.id)}
                  >
                    {t('dealers.showTo', { dealer: t(d.nameKey) })}
                    {((cls && d.likes?.includes(cls)) || (i === 0 && ordered.length > 1)) && (
                      <span class="btn-note">
                        {[cls && d.likes?.includes(cls) ? t('dealers.likes') : '', i === 0 && ordered.length > 1 ? t('dealers.best') : ''].filter(Boolean).join(' · ')}
                      </span>
                    )}
                  </button>
                ))}
                <KeepButton car={c} />
              </>
            )}
          </CarRow>
        );
      })}
    </>
  );
}

/** Dealers hub: cars to sell on top; dealers, exchange rates and branches open as sections. */
export function DealersScreen() {
  return (
    <Hub
      tab="dealers"
      head={<CarsForSale />}
      sections={[
        { id: 'dealers', titleKey: 'hub.dealers', content: () => <DealerList /> },
        { id: 'board', titleKey: 'hub.board', content: () => <BoardPanel /> },
        { id: 'fx', titleKey: 'hub.fx', content: () => <FxPanel /> },
        { id: 'branches', titleKey: 'hub.branches', content: () => <BranchPanel /> },
      ]}
    />
  );
}
