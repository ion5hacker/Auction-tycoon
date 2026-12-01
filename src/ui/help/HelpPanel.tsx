import { useState } from 'preact/hooks';
import { help } from '../../data';
import type { HelpTable } from '../../schemas/help';
import { t } from '../../i18n';
import { helpTable, helpVars } from './tables';

function Table({ name }: { name: HelpTable }) {
  const { head, rows } = helpTable(name);
  return (
    <div class="help-table-wrap">
      <table class="help-table" data-testid={`help-table-${name}`}>
        <thead>
          <tr>{head.map((h) => <th key={h}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** "Gen's notes": a list of articles; one opens at a time. Texts are keys, tables are built from the game data. */
export function HelpPanel() {
  const [openId, setOpenId] = useState<string | null>(null);
  const article = help.find((a) => a.id === openId);
  if (!article) {
    return (
      <div class="panel" data-testid="help">
        <p class="live-note">{t('help.intro')}</p>
        <div class="help-list">
          {help.map((a) => (
            <button key={a.id} class="btn" data-testid={`help-open-${a.id}`} onClick={() => setOpenId(a.id)}>{t(a.titleKey)}</button>
          ))}
        </div>
      </div>
    );
  }
  const vars = helpVars();
  return (
    <div class="panel help-article" data-testid={`help-article-${article.id}`}>
      <button class="btn small" data-testid="help-back" onClick={() => setOpenId(null)}>{t('help.back')}</button>
      <h3 class="limit-title">{t(article.titleKey)}</h3>
      {article.blocks.map((b, i) => ('text' in b ? <p key={i} class="help-text">{t(b.text, vars)}</p> : <Table key={i} name={b.table} />))}
    </div>
  );
}
