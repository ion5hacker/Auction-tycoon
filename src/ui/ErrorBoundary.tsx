import { Component, type ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { t } from '../i18n';
import { exportSave } from '../save/codec';
import { useGame } from '../store/gameStore';

/** Shown instead of a crashed screen: the rest of the app keeps working. */
export function CrashPanel({ onBack }: { onBack(): void }) {
  const [code, setCode] = useState<string | null>(null);
  const exportNow = () => {
    const text = exportSave(useGame.getState().game);
    setCode(text);
    navigator.clipboard?.writeText(text).catch(() => undefined); // no clipboard access: the text field is enough
  };
  return (
    <div class="panel crash" role="alert" data-testid="crash">
      <span class="lot-title">{t('crash.title')}</span>
      <p class="live-note">{t('crash.text')}</p>
      <div class="filters">
        <button class="bid-btn small" data-testid="crash-back" onClick={onBack}>{t('crash.back')}</button>
        <button class="btn small" data-testid="crash-export" onClick={exportNow}>{t('crash.export')}</button>
      </div>
      {code && (
        <>
          <p class="live-note">{t('crash.exported')}</p>
          <textarea class="crash-code" readOnly rows={4} data-testid="crash-code" value={code} onFocus={(e) => e.currentTarget.select()} />
        </>
      )}
    </div>
  );
}

interface Props {
  children: ComponentChildren;
  /** "Back" on the crash panel: leave the broken screen; the boundary then tries to render again. */
  onBack(): void;
}

/** Catches render errors below it so one broken panel does not blank the whole game. */
export class ErrorBoundary extends Component<Props, { error: unknown }> {
  override state = { error: null as unknown };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  override componentDidCatch(error: unknown) {
    console.error('screen crashed', error);
  }

  private back = () => {
    this.props.onBack();
    this.setState({ error: null });
  };

  override render() {
    return this.state.error ? <CrashPanel onBack={this.back} /> : this.props.children;
  }
}
