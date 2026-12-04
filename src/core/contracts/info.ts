import { balance, carById, contractTemplateById, contractTemplates, countryById, dealerById } from '../../data';
import type { Contract, ContractTemplate } from '../../schemas/contracts';
import { DAY_MS } from '../day';
import type { Car } from '../logistics/types';
import type { Lot } from '../lots/types';
import { carAgeYears, countryAccepts } from '../market/age';
import { gradeAtLeast } from '../orders/match';
import { meetsRequires } from '../requires';
import { Rng } from '../rng';
import { localValue } from '../sales/pricing';
import type { GameState } from '../state';
import { dealerVanished } from '../worldEvents/info';

const cfg = () => balance.contracts;

/** Шаблон контракта (клиент) и его страна — страна дилера-посредника. */
export const templateOf = (c: Pick<Contract, 'templateId'>): ContractTemplate | undefined => contractTemplateById.get(c.templateId);
export const countryOf = (t: ContractTemplate): string | undefined => dealerById.get(t.dealerId)?.countryId;

/** Крупные контракты открыты (`balance.contracts.requires`). */
export const contractsOpen = (s: GameState): boolean => meetsRequires(s, cfg().requires);
export const activeContracts = (s: GameState): Contract[] => s.contracts.list.filter((c) => c.accepted);

/** Спрос на модель в стране есть: иначе цена страны 0 и машину «сдали» бы даром. */
const wanted = (modelId: string, countryId: string): boolean => (carById.get(modelId)?.demand[countryId] ?? 0) > 0;

/**
 * Машина подходит под контракт так, как её видно по листу: прибыла в страну клиента, класс, оценка, возраст, спрос в
 * стране есть; клиент её ещё не браковал.
 */
export function fitsContract(car: Car, c: Contract): boolean {
  const t = templateOf(c);
  const countryId = t && countryOf(t);
  if (!t || !countryId || car.status !== 'arrived' || car.seized || car.repair || car.shipment?.countryId !== countryId) return false;
  return lotFitsTemplate(car.lot, t) && wanted(car.lot.modelId, countryId) && !(c.rejected ?? []).includes(car.id);
}

/** Клиент проверяет машину сам: истинная оценка ниже нужной или подвох (скрученный пробег, утопленник…) — не примет. */
export const clientRejects = (car: Car, t: ContractTemplate): boolean => !gradeAtLeast(car.lot.hidden.trueGrade, t.minGrade) || car.lot.hidden.fraud !== null;

/** Выплата за машину: цена в стране клиента по истинной оценке × (1 + надбавка) × (1 − повреждение). Без торга и бюджета дилера. */
export function contractPayout(car: Car, c: Contract): number {
  const t = templateOf(c);
  const country = t && countryById.get(countryOf(t) ?? '');
  const model = carById.get(car.lot.modelId);
  if (!t || !country || !model) return 0;
  return Math.round(localValue(car.lot, model, country, car.lot.hidden.trueGrade) * (1 + cfg().premium) * (1 - car.damage));
}

export type ContractAcceptBlock = 'none' | 'accepted' | 'expired' | 'active' | 'funds';

/** Почему контракт нельзя принять (null — можно): уже принят, предложение истекло, занят лимит, нет денег на залог. */
export function acceptBlock(s: GameState, contractId: string): ContractAcceptBlock | null {
  const c = s.contracts.list.find((x) => x.id === contractId);
  const t = c && templateOf(c);
  if (!c || !t) return 'none';
  if (c.accepted) return 'accepted';
  if (s.clock.gameMs >= c.buyByMs) return 'expired';
  if (activeContracts(s).length >= cfg().maxActive) return 'active';
  if (s.money < t.deposit) return 'funds';
  return null;
}

/** Клиенты, которые могут прийти сейчас: условие шаблона, страна открыта, дилер на месте, такого контракта ещё нет. */
export function eligibleTemplates(s: GameState): ContractTemplate[] {
  return contractTemplates.filter((t) => {
    const country = countryById.get(countryOf(t) ?? '');
    return !!country && meetsRequires(s, t.requires) && meetsRequires(s, country.requires) && !dealerVanished(s, t.dealerId) && !s.contracts.list.some((c) => c.templateId === t.id);
  });
}

/**
 * Новое предложение на день `day` (null — нет): открыто, прошло `everyDays` с прошлого предложения, предложений меньше
 * `maxOffered`, есть подходящий клиент. Клиент — бросок от (сид мира, день): не зависит от частоты тиков.
 */
export function newOffer(s: GameState, day: number): Contract | null {
  if (!contractsOpen(s) || day - s.contracts.lastOfferDay < cfg().everyDays) return null;
  if (s.contracts.list.filter((c) => !c.accepted).length >= cfg().maxOffered) return null;
  const pool = eligibleTemplates(s);
  if (pool.length === 0) return null;
  const t = pool[Rng.from(`${s.seed}:contracts:${day}`).int(0, pool.length - 1)]!;
  const now = s.clock.gameMs;
  return { id: `contract-${s.contracts.nextId}`, templateId: t.id, offeredAtMs: now, buyByMs: now + cfg().offerDays * DAY_MS, accepted: false, deadlineMs: 0, delivered: 0, earned: 0 };
}

/** Лот подходит под контракт по листу (класс, оценка, возраст) — без страны: её решает отправка. */
export function lotFitsTemplate(lot: Lot, t: ContractTemplate): boolean {
  const model = carById.get(lot.modelId);
  return !!model && t.classes.includes(model.class) && gradeAtLeast(lot.grade, t.minGrade) && (t.maxAgeYears === undefined || carAgeYears(lot.year) <= t.maxAgeYears);
}

/**
 * Куда везти лот ради принятого контракта и сколько он там даст: цена страны клиента по листу × (1 + надбавка) × (1 + бонус)
 * — бонус платится от выплаченного, поэтому он часть цены машины. Только пока партия не набрана: машины на складе и в пути
 * туда, подходящие под контракт, вычитаются. null — ни один контракт этот лот не берёт. Общая для штата и бота.
 */
export function contractDestination(s: GameState, lot: Lot): { countryId: string; value: number } | null {
  let best: { countryId: string; value: number } | null = null;
  for (const c of activeContracts(s)) {
    const t = templateOf(c);
    const countryId = t && countryOf(t);
    const country = countryId ? countryById.get(countryId) : undefined;
    const model = carById.get(lot.modelId);
    // Страна должна впустить машину (возраст) и быть открыта; спрос на модель — есть.
    if (!t || !country || !model || !lotFitsTemplate(lot, t) || !wanted(lot.modelId, country.id) || !countryAccepts(country, lot.year) || !meetsRequires(s, country.requires)) continue;
    // Уже идущее под партию: на складе и в пути туда, выигранное и не оплаченное, поручения биддеру.
    const fits = (other: Lot) => other.id !== lot.id && lotFitsTemplate(other, t);
    const pending =
      s.garage.filter((car) => fits(car.lot) && (car.status === 'in_garage' || car.shipment?.countryId === country.id)).length +
      s.purchases.filter((p) => fits(p.lot)).length +
      s.bidder.orders.filter((o) => fits(o.lot)).length;
    if (c.delivered + pending >= t.count) continue;
    const value = localValue(lot, model, country, lot.grade) * (1 + cfg().premium) * (1 + cfg().bonusShare);
    if (!best || value > best.value) best = { countryId: country.id, value };
  }
  return best;
}

/** Первый принятый контракт, под который машина подходит сейчас (по листу), или undefined. */
export const contractFor = (s: GameState, car: Car): Contract | undefined => activeContracts(s).find((c) => fitsContract(car, c));
