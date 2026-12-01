import { useState } from 'preact/hooks';
import { cloud } from '../../cloud/controller';
import type { SaveSummary } from '../../cloud/sync';
import { t } from '../../i18n';
import { formatDateTime, formatYen } from '../../i18n/format';
import { useCloud } from '../../store/cloudStore';

const Summary = ({ s }: { s: SaveSummary | null }) =>
  s ? (
    <p class="live-note">
      {t('cloud.summary', { money: formatYen(s.money), level: s.level, rank: s.rank, day: s.day + 1, deals: s.deals })} · {formatDateTime(s.updatedAt)}
    </p>
  ) : (
    <p class="live-note">{t('cloud.unreadable')}</p>
  );

/** Cloud save: status, linking an e-mail, signing in on another device, and the choice when two saves differ. */
export function CloudPanel() {
  const { status, email, conflict, notice } = useCloud();
  const [value, setValue] = useState('');
  if (status === 'off') return null;
  const valid = /^\S+@\S+\.\S+$/.test(value.trim());
  return (
    <div class="panel" data-testid="cloud">
      <span class="lot-title">{t('cloud.title')}</span>
      <p class="live-note" data-testid="cloud-status">{t(`cloud.status.${status}`)}</p>
      {email ? (
        <p class="live-note" data-testid="cloud-email">{t('cloud.linked', { email })}</p>
      ) : (
        <p class="live-note">{t('cloud.anonymous')}</p>
      )}
      {conflict && (
        <div data-testid="cloud-conflict">
          <p class="live-leader">{t('cloud.conflict')}</p>
          <p class="live-note">{t('cloud.thisDevice')}</p>
          <Summary s={conflict.local} />
          <button class="bid-btn small" data-testid="cloud-keep-local" onClick={() => void cloud?.resolve('local')}>{t('cloud.keepLocal')}</button>
          <p class="live-note">{t('cloud.inCloud')}</p>
          <Summary s={conflict.cloud} />
          <button class="bid-btn small" data-testid="cloud-keep-cloud" onClick={() => void cloud?.resolve('cloud')}>{t('cloud.keepCloud')}</button>
        </div>
      )}
      {!email && (
        <>
          <input class="text-input" type="email" inputMode="email" autocomplete="email" placeholder={t('cloud.emailPlaceholder')} value={value} data-testid="cloud-input" onInput={(e) => setValue((e.target as HTMLInputElement).value)} />
          <button class="bid-btn small" disabled={!valid} data-testid="cloud-link" onClick={() => void cloud?.link(value.trim())}>{t('cloud.link')}</button>
          <button class="btn small" disabled={!valid} data-testid="cloud-signin" onClick={() => void cloud?.signIn(value.trim())}>{t('cloud.signIn')}</button>
        </>
      )}
      {notice && <p class="live-note" data-testid="cloud-notice">{t(notice === 'sent' ? 'cloud.sent' : 'cloud.failed')}</p>}
    </div>
  );
}
