import { Component, type ComponentChildren } from 'preact';
import { t } from '../i18n';
import { SaveExport } from './SaveExport';

/** Shown instead of a crashed screen: the rest of the app keeps working. */
export function CrashPanel({ onBack }: { onBack(): void }) {
  return (
    <div class="panel crash" role="alert" data-testid="crash">
      <span class="lot-title">{t('crash.title')}</span>
      <p class="live-note">{t('crash.text')}</p>
      <button class="bid-btn small" data-testid="crash-back" onClick={onBack}>{t('crash.back')}</button>
      <SaveExport />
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
