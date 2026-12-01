import { feedback } from '../../audio';
import { t } from '../../i18n';
import { useSoundPrefs } from '../../store/soundPrefs';

const pct = (v: number): number => Math.round(v * 100);

/** Sound settings on this device: mute, master and effects volume (with a sample on release), vibration. */
export function SoundPanel() {
  const { muted, master, sfx, vibration, update } = useSoundPrefs();
  const slider = (id: 'master' | 'sfx', value: number) => (
    <label class="sound-row">
      <span>{t(`sound.${id}`)}</span>
      <input
        type="range"
        class="sound-range"
        min={0}
        max={100}
        step={10}
        value={pct(value)}
        disabled={muted}
        data-testid={`sound-${id}`}
        aria-valuetext={`${pct(value)}%`}
        onInput={(e) => update({ [id]: Number((e.target as HTMLInputElement).value) / 100 })}
        onChange={() => feedback('bid')}
      />
      <span class="sound-pct">{pct(value)}%</span>
    </label>
  );
  return (
    <div class="panel" data-testid="sound">
      <span class="lot-title">{t('sound.title')}</span>
      <div class="filters">
        {([false, true] as const).map((off) => (
          <button key={String(off)} class={off === muted ? 'bid-btn small' : 'btn small'} aria-pressed={off === muted} data-testid={`sound-${off ? 'off' : 'on'}`} onClick={() => update({ muted: off })}>
            {t(off ? 'sound.off' : 'sound.on')}
          </button>
        ))}
      </div>
      {slider('master', master)}
      {slider('sfx', sfx)}
      <span class="lot-title">{t('sound.vibration')}</span>
      <div class="filters">
        {([true, false] as const).map((on) => (
          <button key={String(on)} class={on === vibration ? 'bid-btn small' : 'btn small'} aria-pressed={on === vibration} data-testid={`vibration-${on ? 'on' : 'off'}`} onClick={() => { update({ vibration: on }); if (on) feedback('bid'); }}>
            {t(on ? 'story.on' : 'story.off')}
          </button>
        ))}
      </div>
    </div>
  );
}
