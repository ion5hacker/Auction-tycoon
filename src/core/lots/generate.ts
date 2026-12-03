import { balance as defaultBalance, cars as defaultCars } from '../../data';
import type { AuctionHall } from '../../schemas/auctions';
import type { Balance } from '../../schemas/balance';
import type { CarModel } from '../../schemas/cars';
import { remarks as defaultRemarks } from '../../data';
import type { Remark } from '../../schemas/remarks';
import { Rng } from '../rng';
import { roundDown, roundUp } from '../round';
import { makeRemarks } from './remarks';
import { marketPrice } from './pricing';
import type { Defect, Lot, Fraud } from './types';

export interface LotsContext {
  cars: readonly CarModel[];
  balance: Balance;
  remarks: readonly Remark[];
}
const defaults: LotsContext = { cars: defaultCars, balance: defaultBalance, remarks: defaultRemarks };

/** День 0 — понедельник. Возвращает ISO-день недели 1–7. */
export function weekdayOfDay(day: number): number {
  return ((day % 7) + 7) % 7 + 1;
}

export function isAuctionDay(hall: AuctionHall, day: number): boolean {
  return hall.weekdays.includes(weekdayOfDay(day));
}

/** Сколько дней до ближайших торгов зала (0 — сегодня). */
export function daysUntilAuction(hall: AuctionHall, day: number): number {
  for (let i = 0; i < 7; i++) if (isAuctionDay(hall, day + i)) return i;
  throw new Error('hall has no auction days');
}

/** Ключ по весам; обход в заданном порядке ключей — результат детерминирован. */
function weighted(rng: Rng, weights: Record<string, number>, order: readonly string[] = Object.keys(weights)): string {
  return order[rng.weighted(order.map((k) => weights[k] ?? 0))]!;
}

/** Подвох лота: с шансом `fraud.chance` — один из видов по весу, иначе null. */
function rollFraud(rng: Rng, b: Balance): Fraud | null {
  if (rng.float() >= b.fraud.chance) return null;
  const weights = Object.fromEntries(Object.entries(b.fraud.types).map(([k, v]) => [k, v.weight]));
  return weighted(rng, weights) as Fraud;
}

function makeDefects(rng: Rng, count: number, b: Balance): Defect[] {
  const d = b.lots.defects;
  return Array.from({ length: count }, () => {
    const type = weighted(rng, d.typeWeights);
    const code = type === 'X' ? 'X' : type + weighted(rng, d.severityWeights);
    return { code, zone: rng.pick(d.zones) };
  });
}

/**
 * Лоты зала на день. Чистая функция: тот же (сид, зал, день) → те же лоты.
 * В день без торгов зала — пустой список.
 */
export function generateLots(hall: AuctionHall, day: number, worldSeed: string, ctx: LotsContext = defaults): readonly Lot[] {
  if (ctx !== defaults) return buildLots(hall, day, worldSeed, ctx);
  let byHall = memo.get(hall);
  if (!byHall) memo.set(hall, (byHall = new Map()));
  const key = `${worldSeed}:${day}`;
  const hit = byHall.get(key);
  if (hit) return hit;
  const lots = Object.freeze(buildLots(hall, day, worldSeed, ctx));
  if (byHall.size >= MEMO_PER_HALL) byHall.delete(byHall.keys().next().value!);
  byHall.set(key, lots);
  return lots;
}

/**
 * Последние наборы лотов по залу: генерация чистая, а зовут её часто — лента зала, закупщик штата на каждом тике, заказы,
 * офлайн-догон шагами. Набор заморожен: общий для всех, кто его прочёл.
 */
const memo = new WeakMap<AuctionHall, Map<string, readonly Lot[]>>();
const MEMO_PER_HALL = 8;

function buildLots(hall: AuctionHall, day: number, worldSeed: string, ctx: LotsContext): Lot[] {
  if (!isAuctionDay(hall, day)) return [];
  const { cars, balance: b, remarks } = ctx;
  const rng = Rng.from(`${worldSeed}:${hall.id}:${day}`);
  const order = b.lots.gradeOrder;

  // Модели, у которых есть годы выпуска в окне maxAgeYears.
  const ref = b.market.referenceYear;
  // Возраст лотов зала: обычный (новые…`maxAgeYears`) или свой (классический зал — 25+ лет).
  const ages = hall.ageYears ?? { min: 0, max: b.lots.maxAgeYears };
  const pool = cars.filter((c) => c.yearFrom <= ref - ages.min && c.yearTo >= ref - ages.max);
  if (pool.length === 0) throw new Error('no car models fit the allowed lot age range');
  const rarity = Object.fromEntries(pool.map((c) => [c.id, c.rarity * (hall.classWeights?.[c.class] ?? 1)]));
  const poolIds = pool.map((c) => c.id);

  const lots: Lot[] = [];
  for (let n = 1; n <= hall.lotsPerDay; n++) {
    const modelId = weighted(rng, rarity, poolIds);
    const model = pool.find((c) => c.id === modelId)!;
    const year = rng.int(Math.max(model.yearFrom, ref - ages.max), Math.min(model.yearTo, ref - ages.min));
    const age = ref - year;
    const perYear = b.lots.mileagePerYear;
    const mileageKm = Math.round(((age || 0.5) * rng.int(perYear.min, perYear.max)) / 100) * 100;

    const grade = weighted(rng, b.lots.gradeWeights, order);
    const interiorGrade = weighted(rng, b.lots.interiorWeights);

    // Скрытое состояние: оценка иногда врёт на один шаг.
    const gi = order.indexOf(grade);
    let trueGrade = grade;
    let hiddenCount = 0;
    if (rng.float() < b.lots.hidden.mismatchChance) {
      const worse = rng.float() < b.lots.hidden.worseShare;
      const ti = gi + (worse ? 1 : -1);
      if (ti >= 0 && ti < order.length) {
        trueGrade = order[ti]!;
        if (worse) hiddenCount = rng.int(b.lots.hidden.hiddenDefects.min, b.lots.hidden.hiddenDefects.max);
      }
    }

    const shown = b.lots.defects.countByGrade[grade] ?? { min: 0, max: 0 };
    const defects = makeDefects(rng, rng.int(shown.min, shown.max), b);
    const hiddenDefects = makeDefects(rng, hiddenCount, b);

    const market = marketPrice({ model, year, mileageKm, grade: trueGrade, interiorGrade }, b);
    // Цена продажи колеблется вокруг рынка; стартовая и резерв считаются от неё.
    const price = Math.round(market * (1 + (rng.float() * 2 - 1) * b.market.priceNoise));
    const sp = b.lots.startPriceShare;
    const startPrice = Math.max(hall.bidStep, roundDown(price * (sp.min + rng.float() * (sp.max - sp.min)), hall.bidStep));
    const hasReserve = rng.float() < b.lots.reserveChance;
    const rs = b.lots.reserveShare;
    const reserve = hasReserve
      ? Math.max(startPrice, roundUp(price * (rs.min + rng.float() * (rs.max - rs.min)), hall.bidStep))
      : null;

    const id = `${hall.id}-${day}-${n}`;
    // Подвох — от своего потока ГСЧ: остальные поля лотов не сдвигаются (сейвы и тесты, завязанные на них, целы).
    const hidden = { trueGrade, hiddenDefects, fraud: rollFraud(Rng.from(`${worldSeed}:${id}:fraud`), b) };
    lots.push({
      id,
      hallId: hall.id,
      day,
      number: n,
      modelId: model.id,
      year,
      mileageKm,
      grade,
      interiorGrade,
      defects,
      seconds: rng.int(Math.round(hall.lotSeconds.min), Math.round(hall.lotSeconds.max)),
      startPrice,
      reserve,
      marketPrice: market,
      hidden,
      remarks: makeRemarks(Rng.from(`${worldSeed}:${id}:remarks`), { grade, hidden }, remarks, b),
    });
  }
  return lots;
}
