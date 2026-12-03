import { containerQuote, containerSlots } from '../../core/containers/info';
import { carById, carrierById, countryById, portById } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';
import { StorageNote } from './StorageNote';

/** Containers being filled in port: route, places taken, the cars (each can be taken out), send now even if not full. */
export function ContainerPanel() {
  const game = useGame((s) => s.game);
  const unload = useGame((s) => s.unloadContainer);
  const send = useGame((s) => s.sendContainer);
  const open = game.containers.open;
  if (open.length === 0) return null;
  const slots = containerSlots(game);
  return (
    <>
      <h2 class="section-title">{t('container.title')}</h2>
      {open.map((box) => {
        const q = containerQuote(game, box);
        const full = box.carIds.length >= slots;
        return (
          <div key={box.id} class="panel route" data-testid={`container-${box.id}`}>
            <p class="lot-title">
              {t('container.route', { country: t(countryById.get(box.countryId)!.nameKey), port: t(portById.get(box.portId)!.nameKey), carrier: t(carrierById.get(box.carrierId)!.nameKey) })}
            </p>
            <p class="live-note" data-testid={`container-slots-${box.id}`}>{t('container.slots', { n: box.carIds.length, slots })}</p>
            {box.carIds.map((carId) => {
              const car = game.garage.find((c) => c.id === carId);
              if (!car) return null;
              return (
                <div key={carId} class="container-car">
                  <p class="live-note">{t(carById.get(car.lot.modelId)!.nameKey)} · {car.lot.year}</p>
                  <StorageNote car={car} />
                  <button class="btn small" data-testid={`container-unload-${carId}`} onClick={() => unload(carId)}>{t('container.unload')}</button>
                </div>
              );
            })}
            {q && (
              <button class="bid-btn small" data-testid={`container-send-${box.id}`} disabled={game.money < q.total} onClick={() => send(box.id)}>
                {game.money < q.total ? t('garage.ship.noFunds') : t(full ? 'container.send' : 'container.sendPartial', { total: formatYen(q.total) })}
              </button>
            )}
          </div>
        );
      })}
    </>
  );
}
