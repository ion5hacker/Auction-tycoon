import { useState } from 'preact/hooks';
import { dayOf } from '../../core/clock';
import { shareReason } from '../../core/sales/share';
import type { Deal } from '../../core/sales/types';
import { balance } from '../../data';
import { t } from '../../i18n';
import { spriteManifest } from '../../scene/assets';
import { usePalette } from '../../store/themeStore';
import { useToast } from '../../store/toastStore';
import { dealCardOps } from './card';
import { renderCard, shareImage } from './shareImage';

/** "Share" for a notable deal (record or big profit): a pixel card in the current theme, shared or saved as PNG. */
export function ShareDealButton({ deal, journal }: { deal: Deal; journal: readonly Deal[] }) {
  const palette = usePalette();
  const toast = useToast((s) => s.show);
  const [busy, setBusy] = useState(false);
  const reason = shareReason(journal, deal);
  if (!reason) return null;
  const onShare = async () => {
    setBusy(true);
    try {
      const day = dayOf(deal.soldAtMs, balance.dayLengthMinutes * 60_000);
      const blob = await renderCard(dealCardOps(deal, reason, day), palette, spriteManifest);
      const outcome = blob ? await shareImage(blob, `auction-tycoon-${deal.carId}.png`, t('app.title')) : 'failed';
      if (outcome === 'downloaded' || outcome === 'failed') toast(`share.${outcome}`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <button class="btn small" data-testid={`share-${deal.carId}`} disabled={busy} onClick={onShare}>
      {t(reason === 'record' ? 'share.button.record' : 'share.button')}
    </button>
  );
}
