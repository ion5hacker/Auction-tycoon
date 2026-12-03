import { formatCurrency, formatNumber, formatYen } from '../../i18n/format';

/** Amount picker: -/+ one bid step and ten steps. Buttons are 44px+ for thumbs; on narrow screens minus goes over plus. */
export function AmountStepper({ value, step, min, onChange, currency }: { value: number; step: number; min: number; onChange: (v: number) => void; currency?: string }) {
  const big = step * 10;
  const set = (v: number) => onChange(Math.max(min, v));
  return (
    <div class="stepper">
      <div class="stepper-row">
        <div class="stepper-pair">
          <button class="btn" onClick={() => set(value - big)}>−{formatNumber(big)}</button>
          <button class="btn" onClick={() => set(value - step)}>−{formatNumber(step)}</button>
        </div>
        <div class="stepper-pair">
          <button class="btn" onClick={() => set(value + step)}>+{formatNumber(step)}</button>
          <button class="btn" onClick={() => set(value + big)}>+{formatNumber(big)}</button>
        </div>
      </div>
      <p class="stepper-value" data-testid="stepper-value">{currency && currency !== 'JPY' ? formatCurrency(value, currency) : formatYen(value)}</p>
    </div>
  );
}
