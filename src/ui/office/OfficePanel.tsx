import { currentOffice, nextOffice } from '../../core/office/info';
import { buyBlock, upgradeBlock } from '../../core/systems/office';
import { balance, furniture, furnitureById } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';
import { runwayAfterUpgrade } from '../../core/finance/upkeep';
import { RunwayWarning } from './UpkeepForecast';

/** Office level, upgrade and furniture. */
export function OfficePanel() {
  const game = useGame((s) => s.game);
  const upgrade = useGame((s) => s.upgradeOffice);
  const buy = useGame((s) => s.buyFurniture);
  const sell = useGame((s) => s.sellFurniture);
  const cur = currentOffice(game);
  const next = nextOffice(game);
  const block = upgradeBlock(game);
  const owned = game.office.furniture;
  return (
    <div class="panel" data-testid="office">
      <h2 class="section-title">{t('office.title')}</h2>
      <p class="lot-title" data-testid="office-level">{t('office.level', { level: cur.level, name: t(cur.nameKey) })}</p>
      <p class="live-note" data-testid="office-rent">{cur.rentPerDay === 0 ? t('office.rent.free') : t('office.rent', { amount: formatYen(cur.rentPerDay) })}</p>
      <p class="live-note" data-testid="office-slots">{t('office.slots', { used: owned.length, total: cur.furnitureSlots })}</p>
      {next && (
        <>
          <p class="live-note">{t('office.upgrade.next', { name: t(next.nameKey), seats: next.seats, rent: formatYen(next.rentPerDay) })}</p>
          <button class="bid-btn small" data-testid="office-upgrade" disabled={block !== null} onClick={upgrade}>
            {block === null ? t('office.upgrade', { cost: formatYen(next.upgradeCost) }) : t(`office.blocked.${block}`)}
          </button>
          {block === null && <RunwayWarning days={runwayAfterUpgrade(game)} testId="runway-upgrade" />}
        </>
      )}
      <h2 class="section-title">{t('furniture.title')}</h2>
      {owned.map((id) => {
        const f = furnitureById.get(id)!;
        return (
          <div key={id} class="staff-row" data-testid={`owned-${id}`}>
            <span class="lot-title">{t(f.nameKey)}</span>
            <span class="lot-sub">{t(f.descKey)}</span>
            <button class="btn" data-testid={`sell-${id}`} onClick={() => sell(id)}>
              {t('furniture.sell', { amount: formatYen(Math.round(f.cost * balance.office.refundShare)) })}
            </button>
          </div>
        );
      })}
      {furniture.filter((f) => !owned.includes(f.id)).map((f) => {
        const b = buyBlock(game, f.id);
        return (
          <div key={f.id} class="staff-row" data-testid={`shop-${f.id}`}>
            <span class="lot-title">{t(f.nameKey)}</span>
            <span class="lot-sub">{t(f.descKey)}</span>
            <button class="bid-btn small" data-testid={`buy-${f.id}`} disabled={b !== null} onClick={() => buy(f.id)}>
              {b === null || b === 'unknown' ? t('furniture.buy', { cost: formatYen(f.cost) }) : t(`office.blocked.${b}`)}
            </button>
          </div>
        );
      })}
    </div>
  );
}
