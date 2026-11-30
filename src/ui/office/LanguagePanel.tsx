import { LOCALES, t } from '../../i18n';
import { chooseLocale } from '../../i18n/locale';
import { useLocale } from '../useLocale';

/** Language choice: remembered on this device, applied at once. */
export function LanguagePanel() {
  const current = useLocale();
  return (
    <div class="panel" data-testid="language">
      <span class="lot-title">{t('lang.title')}</span>
      <div class="filters">
        {LOCALES.map((l) => (
          <button key={l} class={l === current ? 'bid-btn small' : 'btn small'} aria-pressed={l === current} data-testid={`lang-${l}`} onClick={() => chooseLocale(l)}>
            {t(`lang.${l}`, undefined, l)}
          </button>
        ))}
      </div>
    </div>
  );
}
