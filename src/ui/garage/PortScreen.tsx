import { carrierById, countryById, portById } from '../../data';
import { t } from '../../i18n';
import { formatDuration, formatPercent } from '../../i18n/format';
import { useGame } from '../../store/gameStore';
import { useClockTick } from '../useClockTick';
import { SeizedNotice } from './SeizedNotice';
import { CarRow } from './CarRow';
import { PortMap } from './PortMap';
import { FleetPanel } from './FleetPanel';
import { WarehousePanel } from './WarehousePanel';
import { Hub } from '../Hub';

/** Port hub: the map and the cars at sea on top; own warehouses and ships open as sections. */
export function PortScreen() {
  return (
    <Hub
      tab="shipping"
      head={<Shipments />}
      sections={[
        { id: 'warehouses', titleKey: 'hub.warehouses', content: () => <WarehousePanel /> },
        { id: 'fleet', titleKey: 'hub.fleet', content: () => <FleetPanel /> },
      ]}
    />
  );
}

/** Cars at sea with a countdown, and cars that have arrived (waiting for a dealer). */
function Shipments() {
  const game = useGame((s) => s.game);
  const transit = game.garage.filter((c) => c.status === 'shipping');
  const arrived = game.garage.filter((c) => c.status === 'arrived');
  useClockTick(transit.length > 0);

  if (transit.length === 0 && arrived.length === 0) {
    return (
      <>
        <PortMap />
        <div class="panel" data-testid="port-empty">{t('port.empty')}</div>
      </>
    );
  }

  return (
    <>
      <PortMap />
      {transit.length > 0 && <h2 class="section-title">{t('port.transit.title')}</h2>}
      {transit.map((c) => {
        const sh = c.shipment!;
        const total = sh.arrivesAtMs - sh.departedAtMs;
        const done = Math.min(1, Math.max(0, (game.clock.gameMs - sh.departedAtMs) / total));
        return (
          <CarRow key={c.id} lot={c.lot} testId={`transit-${c.id}`}>
            <p class="live-note">{t('port.to', { to: t(countryById.get(sh.countryId)!.nameToKey) })}</p>
            <p class="live-note" data-testid={`via-${c.id}`}>{t('port.via', { port: t(portById.get(sh.portId)!.nameKey), carrier: t(carrierById.get(sh.carrierId)!.nameKey) })}</p>
            <div class="progress" role="progressbar" aria-valuenow={Math.round(done * 100)} aria-valuemin={0} aria-valuemax={100}>
              <div class="progress-bar" data-testid={`bar-${c.id}`} style={{ width: `${Math.floor(done * 20) * 5}%` }} />
            </div>
            {game.clock.gameMs < sh.departedAtMs && (
              <p class="live-note" data-testid={`depart-${c.id}`}>{t('port.waiting', { time: formatDuration(sh.departedAtMs - game.clock.gameMs) })}</p>
            )}
            <p class="eta" data-testid={`eta-${c.id}`}>{t('port.eta', { time: formatDuration(sh.arrivesAtMs - game.clock.gameMs) })}</p>
          </CarRow>
        );
      })}
      {arrived.length > 0 && <h2 class="section-title">{t('port.arrived.title')}</h2>}
      {arrived.map((c) => (
        <CarRow key={c.id} lot={c.lot} testId={`arrived-${c.id}`}>
          <p class="live-leader" data-leader="player">{t('port.arrived', { in: t(countryById.get(c.shipment!.countryId)!.nameInKey) })}</p>
          {c.damage > 0 && <p class="live-note" data-sign="neg" data-testid={`damaged-${c.id}`}>{t('port.damaged', { pct: formatPercent(c.damage) })}</p>}
          <SeizedNotice car={c} />
        </CarRow>
      ))}
    </>
  );
}
