import { t } from '../i18n';
import { useGame } from '../store/gameStore';
import { TutorialBanner } from './TutorialBanner';
import { AwayReport } from './AwayReport';
import { BottomNav } from './BottomNav';
import { MoneyBar } from './MoneyBar';
import { AuctionScreen } from './auction/AuctionScreen';
import { GarageScreen } from './garage/GarageScreen';
import { DealersScreen } from './dealers/DealersScreen';
import { OfficeScreen } from './office/OfficeScreen';
import { OrdersScreen } from './dealers/OrdersScreen';
import { PortScreen } from './garage/PortScreen';
import { useLocale } from './useLocale';

export function App() {
  const tab = useGame((s) => s.tab);
  const locale = useLocale();
  return (
    // key: the tree is rebuilt on a language change, so every t() is re-evaluated
    <div class="shell" key={locale}>
      <MoneyBar />
      <TutorialBanner />
      <main class="screen" data-tab={tab}>
        {tab === 'auction' ? (
          <AuctionScreen />
        ) : tab === 'garage' ? (
          <GarageScreen />
        ) : tab === 'shipping' ? (
          <PortScreen />
        ) : tab === 'dealers' ? (
          <DealersScreen />
        ) : tab === 'orders' ? (
          <OrdersScreen />
        ) : tab === 'office' ? (
          <OfficeScreen />
        ) : (
          <div class="panel">
            <p>{t(`screen.${tab}.empty`)}</p>
          </div>
        )}
      </main>
      <BottomNav />
      <AwayReport />
      <div class="rotate-hint" role="alert">
        {t('orientation.rotate')}
      </div>
    </div>
  );
}
