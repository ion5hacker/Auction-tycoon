import '@fontsource/pixelify-sans/latin-400.css';
import '@fontsource/pixelify-sans/cyrillic-400.css';
import '@fontsource/press-start-2p/latin-400.css';
import '@fontsource/press-start-2p/cyrillic-400.css';
import './ui/styles.css';
import './ui/auction.css';
import './ui/garage.css';
import { render } from 'preact';
import { boot } from './boot';
import { initLocale } from './i18n/locale';
import { App } from './ui/App';
import { installGlobalErrorHandlers } from './ui/globalErrors';
import { blockZoomGestures } from './ui/noZoom';

installGlobalErrorHandlers(window);
blockZoomGestures(document);

// Словарь языка и сейв грузятся параллельно; первая отрисовка ждёт оба.
void Promise.allSettled([initLocale(), boot()]).then(() => {
  render(<App />, document.getElementById('app')!);
});
