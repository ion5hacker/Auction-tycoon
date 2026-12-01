import { meetsRequires } from '../../core/requires';
import { countries, dealers } from '../../data';
import { t } from '../../i18n';
import { useGame } from '../../store/gameStore';
import { CarRow } from '../garage/CarRow';
import { Hub } from '../Hub';
import { requirementText } from '../requirements';
import { BranchPanel } from './BranchPanel';
import { BoardPanel } from './BoardPanel';
import { DealerCard } from './DealerCard';
import { FxPanel } from './FxPanel';
import { SalePanel } from './SalePanel';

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
  if (arrived.length === 0) return <div class="panel" data-testid="dealers-empty">{t('dealers.noCars')}</div>;
  return (
    <>
      <h2 class="section-title">{t('dealers.cars.title')}</h2>
      {arrived.map((c) => {
        const dealer = dealers.find((d) => d.countryId === c.shipment?.countryId);
        return (
          <CarRow key={c.id} lot={c.lot} testId={`sellable-${c.id}`}>
            {game.sales.offers[c.id] ? (
              <SalePanel car={c} />
            ) : (
              dealer && (
                <button class="bid-btn small" data-testid={`sale-open-${c.id}`} onClick={() => openSale(c.id, dealer.id)}>
                  {t('dealers.show')}
                </button>
              )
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
