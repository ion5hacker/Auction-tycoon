import './zodConfig'; // первым: до загрузки схем и данных
import '@fontsource/pixelify-sans/latin-400.css';
import '@fontsource/pixelify-sans/cyrillic-400.css';
import '@fontsource/press-start-2p/latin-400.css';
import '@fontsource/press-start-2p/cyrillic-400.css';
import './ui/styles.css';
import './ui/screens.css';
import './ui/auction.css';
import './ui/garage.css';
import { render } from 'preact';
import { boot } from './boot';
import { registerUpdates } from './pwa';
import { initLocale } from './i18n/locale';
import { App } from './ui/App';
import { useGame } from './store/gameStore';
import { installGlobalErrorHandlers } from './ui/globalErrors';
import { blockZoomGestures } from './ui/noZoom';
import { installSound } from './audio';
import { installAchievementToasts } from './ui/achievementToasts';
import { installContractToasts } from './ui/contractToasts';
import { applyThemeToDocument, useTheme } from './store/themeStore';

installGlobalErrorHandlers(window);
blockZoomGestures(document);
installSound(document);
installAchievementToasts();
installContractToasts();
applyThemeToDocument(useTheme.getState().theme); // до первой отрисовки: без вспышки темы по умолчанию

// Словарь языка и сейв грузятся параллельно; первая отрисовка ждёт оба.
const booted = boot();
void Promise.allSettled([initLocale(), booted]).then(() => {
  render(<App />, document.getElementById('app')!);
});
// Перед перезапуском на новой версии — записать сейв (если автосейв включён).
registerUpdates(async () => {
  const manager = await booted;
  const { game, saveEnabled } = useGame.getState();
  if (saveEnabled) await manager.saveNow(game);
});
