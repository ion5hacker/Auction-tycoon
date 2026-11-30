import { t } from '../i18n';
import { useGame } from '../store/gameStore';
import { BottomNav } from './BottomNav';
import { MoneyBar } from './MoneyBar';
import { AuctionScreen } from './auction/AuctionScreen';

export function App() {
  const tab = useGame((s) => s.tab);
  return (
    <div class="shell">
      <MoneyBar />
      <main class="screen" data-tab={tab}>
        {tab === 'auction' ? (
          <AuctionScreen />
        ) : (
          <div class="panel">
            <p>{t(`screen.${tab}.empty`)}</p>
          </div>
        )}
      </main>
      <BottomNav />
      <div class="rotate-hint" role="alert">
        {t('orientation.rotate')}
      </div>
    </div>
  );
}
