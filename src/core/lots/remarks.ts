import type { Balance } from '../../schemas/balance';
import type { Remark } from '../../schemas/remarks';
import type { Rng } from '../rng';
import type { Lot } from './types';

/** Взвешенный выбор без повторов; `pool` изменяется. */
function pickWeighted(rng: Rng, pool: Remark[]): Remark {
  let x = rng.float() * pool.reduce((s, r) => s + r.weight, 0);
  const i = Math.max(0, pool.findIndex((r) => (x -= r.weight) < 0));
  return pool.splice(i, 1)[0]!;
}

/**
 * Замечания инспектора для лота (id из каталога). Подсказка о скрытом состоянии выпадает с шансом,
 * у чистой машины иногда бывает ложная тревога; сверху — нейтральный шум. Порядок перемешан, чтобы
 * подсказку нельзя было найти по месту в списке. `rng` — отдельный поток лота, не общий поток генератора:
 * добавление замечаний не меняет остальные характеристики лотов.
 */
export function makeRemarks(rng: Rng, lot: Pick<Lot, 'grade' | 'hidden'>, catalog: readonly Remark[], b: Balance): string[] {
  const order = b.lots.gradeOrder;
  const gi = order.indexOf(lot.grade);
  const ti = order.indexOf(lot.hidden.trueGrade);
  const bad = lot.hidden.hiddenDefects.length > 0 || ti > gi;
  const good = ti < gi;
  const of = (when: Remark['when']) => catalog.filter((r) => r.when === when);

  const picked: Remark[] = [];
  const r = b.remarks;
  if (bad) {
    if (rng.float() < r.hintChance) picked.push(pickWeighted(rng, of('hidden_bad')));
  } else if (good) {
    if (rng.float() < r.goodHintChance) picked.push(pickWeighted(rng, of('hidden_good')));
  } else if (rng.float() < r.falseAlarmChance) {
    picked.push(pickWeighted(rng, of('hidden_bad')));
  }
  const noise = of('any');
  for (let n = rng.int(r.noise.min, r.noise.max); n > 0 && noise.length > 0; n--) picked.push(pickWeighted(rng, noise));

  for (let i = picked.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [picked[i], picked[j]] = [picked[j]!, picked[i]!];
  }
  return picked.map((x) => x.id);
}
