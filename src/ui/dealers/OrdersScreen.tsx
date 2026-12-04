import { t } from '../../i18n';
import { OrdersPanel } from './OrdersPanel';
import { ContractsPanel } from './ContractsPanel';

/** Orders: what dealers asked for, the price or budget, deadlines, and the cars that fit; big contracts below. */
export function OrdersScreen() {
  return (
    <section class="garage">
      <h2 class="section-title">{t('orders.title')}</h2>
      <OrdersPanel />
      <ContractsPanel />
    </section>
  );
}
