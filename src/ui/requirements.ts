import { staffRoleById } from '../data';
import type { Requires } from '../schemas/common';
import { t } from '../i18n';
import { formatYen } from '../i18n/format';

/** An unlock condition from the data as a readable line ("needs staff: Lawyer, needs office level 2"). */
export function requirementText(r: Requires): string {
  const parts: string[] = [];
  for (const id of r.staff ?? []) parts.push(t('requires.staff', { role: t(staffRoleById.get(id)?.nameKey ?? 'staff.title') }));
  if (r.officeLevel !== undefined && r.officeLevel > 1) parts.push(t('requires.officeLevel', { level: r.officeLevel }));
  if (r.rank !== undefined && r.rank > 1) parts.push(t('requires.rank', { rank: r.rank }));
  if (r.deals !== undefined) parts.push(t('requires.deals', { count: r.deals }));
  if (r.countries !== undefined) parts.push(t('requires.countries', { count: r.countries }));
  if (r.reputation !== undefined) parts.push(t('requires.reputation', { count: r.reputation }));
  if (r.money !== undefined) parts.push(t('requires.money', { amount: formatYen(r.money) }));
  return parts.join(', ');
}
