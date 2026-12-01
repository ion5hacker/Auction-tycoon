import { t } from '../../i18n';
import { THEMES } from '../../schemas/scene';
import { useTheme } from '../../store/themeStore';

/** Color theme: remembered on this device, applied at once (CSS variables and canvases). */
export function ThemePanel() {
  const current = useTheme((s) => s.theme);
  const choose = useTheme((s) => s.setTheme);
  return (
    <div class="panel" data-testid="theme">
      <span class="lot-title">{t('theme.title')}</span>
      <div class="filters">
        {THEMES.map((th) => (
          <button key={th} class={th === current ? 'bid-btn small' : 'btn small'} aria-pressed={th === current} data-testid={`theme-${th}`} onClick={() => choose(th)}>
            {t(`theme.${th}`)}
          </button>
        ))}
      </div>
    </div>
  );
}
