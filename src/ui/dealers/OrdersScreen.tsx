import { t } from '../../i18n';
import { OrdersPanel } from './OrdersPanel';

/** Orders: what dealers asked for, the price or budget, deadlines, and the cars that fit. */
export function OrdersScreen() {
  return (
    <section class="garage">
      <h2 class="section-title">{t('orders.title')}</h2>
      <OrdersPanel />
    </section>
  );
}
