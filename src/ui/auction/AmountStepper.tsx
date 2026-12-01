import { formatCompact, formatCurrency, formatYen } from '../../i18n/format';

/** Amount picker: -/+ one bid step and ten steps, 2×2 so the wide pixel font fits. Buttons are 44px+ for thumbs. */
export function AmountStepper({ value, step, min, onChange, currency }: { value: number; step: number; min: number; onChange: (v: number) => void; currency?: string }) {
  const big = step * 10;
  const set = (v: number) => onChange(Math.max(min, v));
  return (
    <div class="stepper">
      <div class="stepper-row">
        <button class="btn" onClick={() => set(value - step)}>−{formatCompact(step)}</button>
        <button class="btn" onClick={() => set(value + step)}>+{formatCompact(step)}</button>
        <button class="btn" onClick={() => set(value - big)}>−{formatCompact(big)}</button>
        <button class="btn" onClick={() => set(value + big)}>+{formatCompact(big)}</button>
      </div>
      <p class="stepper-value" data-testid="stepper-value">{currency && currency !== 'JPY' ? formatCurrency(value, currency) : formatYen(value)}</p>
    </div>
  );
}
