import { t } from '../i18n';
import { useAuctionUi } from '../store/auctionUi';
import { useGame, type Tab } from '../store/gameStore';
import { useNav } from '../store/navStore';
import { TutorialBanner } from './TutorialBanner';
import { AwayReport } from './AwayReport';
import { BottomNav } from './BottomNav';
import { ErrorBoundary } from './ErrorBoundary';
import { MoneyBar } from './MoneyBar';
import { Toast } from './Toast';
import { SaleFx } from './SaleFx';
import { BankruptcyScreen } from './BankruptcyScreen';
import { UpdateBar } from './UpdateBar';
import { StoryDialog } from './story/StoryDialog';
import { AuctionScreen } from './auction/AuctionScreen';
import { GarageScreen } from './garage/GarageScreen';
import { DealersScreen } from './dealers/DealersScreen';
import { OfficeScreen } from './office/OfficeScreen';
import { OrdersScreen } from './dealers/OrdersScreen';
import { PortScreen } from './garage/PortScreen';
import { useLocale } from './useLocale';

function Screen({ tab }: { tab: Tab }) {
  switch (tab) {
    case 'auction':
      return <AuctionScreen />;
    case 'garage':
      return <GarageScreen />;
    case 'shipping':
      return <PortScreen />;
    case 'dealers':
      return <DealersScreen />;
    case 'orders':
      return <OrdersScreen />;
    case 'office':
      return <OfficeScreen />;
  }
}

/** Leaves a crashed screen: out of an open section to its menu, out of a lot sheet to the list, otherwise to the previous tab. */
function leaveScreen(): void {
  const { tab, prevTab, setTab } = useGame.getState();
  const nav = useNav.getState();
  if (nav.sections[tab]) return nav.close(tab);
  const auction = useAuctionUi.getState();
  if (tab === 'auction' && auction.selectedLotId) return auction.select(null);
  setTab(prevTab !== tab ? prevTab : tab === 'office' ? 'auction' : 'office');
}

function Shell() {
  const tab = useGame((s) => s.tab);
  const bankrupt = useGame((s) => s.game.bankruptcy !== null);
  const locale = useLocale();
  if (bankrupt) {
    return (
      <div class="shell" key={locale}>
        <BankruptcyScreen />
      </div>
    );
  }
  return (
    // key: the tree is rebuilt on a language change, so every t() is re-evaluated
    <div class="shell" key={locale}>
      <MoneyBar />
      <TutorialBanner />
      <main class="screen" data-tab={tab}>
        {/* key: a crash stays on its own tab; another tab renders afresh */}
        <ErrorBoundary key={tab} onBack={leaveScreen}>
          <Screen tab={tab} />
        </ErrorBoundary>
      </main>
      <StoryDialog />
      <UpdateBar />
      <Toast />
      <SaleFx />
      <BottomNav />
      <AwayReport />
      <div class="rotate-hint" role="alert">
        {t('orientation.rotate')}
      </div>
    </div>
  );
}

/** The outer boundary catches crashes outside the screen (top bar, banners): "Back" retries from the office. */
export function App() {
  return (
    <ErrorBoundary onBack={() => useGame.getState().setTab('office')}>
      <Shell />
    </ErrorBoundary>
  );
}
