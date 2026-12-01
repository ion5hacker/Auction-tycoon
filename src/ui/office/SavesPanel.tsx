import { useEffect, useState } from 'preact/hooks';
import type { GameState } from '../../core/state';
import { balance } from '../../data';
import { t } from '../../i18n';
import { formatDateTime, formatYen } from '../../i18n/format';
import { activeBackups, type Snapshot } from '../../save/backups';
import { importSave, parseSave } from '../../save/codec';
import { summarize } from '../../save/summary';
import { useGame } from '../../store/gameStore';
import { SaveExport } from '../SaveExport';

/** One line per snapshot: what is inside it, so the player can pick. */
function label(s: Snapshot): string {
  const date = formatDateTime(s.savedAt);
  if (s.kind === 'premigration') return t('saves.premigration', { version: s.version, date });
  const sum = summarize({ data: s.data, updatedAt: s.savedAt });
  return sum ? t('saves.daily', { day: sum.day + 1, money: formatYen(sum.money), date }) : t('saves.unreadable');
}

function readable(s: Snapshot): GameState | null {
  try {
    return parseSave(s.data);
  } catch {
    return null;
  }
}

/** Local backups (one per game day, plus a copy taken before a game update), export and import as a string. */
export function SavesPanel() {
  const [list, setList] = useState<Snapshot[] | null>(null);
  const [pending, setPending] = useState<GameState | null>(null);
  const [note, setNote] = useState<'restored' | 'bad' | 'unreadable' | null>(null);
  const [text, setText] = useState('');
  const restore = useGame((s) => s.restore);

  useEffect(() => {
    activeBackups?.list().then(setList, () => setList([]));
  }, []);

  const pick = (s: Snapshot) => {
    const state = readable(s);
    setNote(state ? null : 'unreadable');
    setPending(state);
  };
  const load = () => {
    try {
      setPending(importSave(text));
      setNote(null);
    } catch {
      setNote('bad');
    }
  };
  const confirm = () => {
    restore(pending!);
    setPending(null);
    setText('');
    setNote('restored');
  };

  return (
    <div class="panel" data-testid="saves">
      <span class="lot-title">{t('saves.title')}</span>
      <p class="live-note">{t('saves.hint', { count: balance.saveBackups })}</p>
      {list && list.length === 0 && <p class="live-note" data-testid="saves-none">{t('saves.none')}</p>}
      {list?.map((s, i) => (
        <div class="save-row" key={`${s.kind}-${s.savedAt}-${i}`}>
          <p class="live-note" data-testid="saves-item">{label(s)}</p>
          <button class="btn small" data-testid={`saves-restore-${i}`} onClick={() => pick(s)}>{t('saves.restore')}</button>
        </div>
      ))}
      {pending && (
        <div data-testid="saves-confirm">
          <p class="live-leader">{t('saves.confirm')}</p>
          <div class="filters">
            <button class="bid-btn small" data-testid="saves-yes" onClick={confirm}>{t('saves.yes')}</button>
            <button class="btn small" data-testid="saves-no" onClick={() => setPending(null)}>{t('saves.cancel')}</button>
          </div>
        </div>
      )}
      {note && <p class="live-note" data-testid="saves-note">{t(`saves.note.${note}`)}</p>}
      <SaveExport />
      <textarea class="save-code" rows={2} data-testid="saves-import-text" placeholder={t('saves.importHint')} value={text} onInput={(e) => setText(e.currentTarget.value)} />
      <button class="btn small" data-testid="saves-import" disabled={!text.trim()} onClick={load}>{t('saves.import')}</button>
    </div>
  );
}
