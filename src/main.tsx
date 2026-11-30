import '@fontsource/pixelify-sans/latin-400.css';
import '@fontsource/pixelify-sans/cyrillic-400.css';
import '@fontsource/press-start-2p/latin-400.css';
import '@fontsource/press-start-2p/cyrillic-400.css';
import './ui/styles.css';
import './ui/auction.css';
import './ui/garage.css';
import { render } from 'preact';
import { boot } from './boot';
import { t } from './i18n';
import { App } from './ui/App';
import { blockZoomGestures } from './ui/noZoom';

document.title = t('app.title');
blockZoomGestures(document);

void boot().finally(() => {
  render(<App />, document.getElementById('app')!);
});
