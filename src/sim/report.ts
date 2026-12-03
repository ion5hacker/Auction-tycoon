import type { SimResult } from './run';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US').padStart(12);

/** Таблица каждые `every` дней и ASCII-кривая чистого капитала. */
export function formatReport(title: string, r: SimResult, every = 10): string {
  const lines = [`== ${title}`, `${'day'.padStart(4)}${'money'.padStart(13)}${'netWorth'.padStart(13)}${'deals'.padStart(7)}${'profit'.padStart(13)}${'lvl'.padStart(5)}${'rank'.padStart(5)}${'debt'.padStart(11)}${'ctry'.padStart(5)}${'own'.padStart(4)}`];
  for (const row of r.rows) {
    if (row.day % every === 0 || row.day === r.rows.length) {
      lines.push(`${String(row.day).padStart(4)}${fmt(row.money)}${fmt(row.netWorth)}${String(row.deals).padStart(7)}${fmt(row.profit)}${String(row.level).padStart(5)}${String(row.rank).padStart(5)}${fmt(row.debt).slice(1)}${String(row.countries).padStart(5)}${String(row.assets).padStart(4)}`);
    }
  }
  const max = Math.max(...r.rows.map((x) => x.netWorth), 1);
  lines.push('netWorth:');
  for (const row of r.rows.filter((x) => x.day % every === 0)) {
    lines.push(`${String(row.day).padStart(4)} ${'#'.repeat(Math.max(0, Math.round((row.netWorth / max) * 40)))}`);
  }
  const days = r.rows.length || 1;
  lines.push(`deals ${r.deals} (${(r.deals / days).toFixed(2)}/day), profit ${Math.round(r.profit).toLocaleString('en-US')}, loss-making ${(r.lossShare * 100).toFixed(0)}%, storage ${Math.round(r.storagePaid).toLocaleString('en-US')}, containers ${r.containers}`);
  if (r.owned.length) lines.push(`owned: ${r.owned.join(', ')}`);
  if (r.bankruptDay !== null) lines.push(`BANKRUPT on day ${r.bankruptDay}`);
  lines.push(`rivals: took ${r.rivals.taken}, lost to bot ${r.rivals.beaten}, won ${r.rivals.wins}; repairs ≥${r.repairs}, collection ${r.collection}`);
  return lines.join('\n');
}
