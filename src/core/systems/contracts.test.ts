import { describe, expect, it } from 'vitest';
import { balance, carById, contractTemplateById, contractTemplates, countryById, dealerById } from '../../data';
import type { Contract } from '../../schemas/contracts';
import { contractDestination, contractPayout, eligibleTemplates, fitsContract, newOffer } from '../contracts/info';
import { DAY_MS } from '../day';
import { applyAction, tickAll } from '../game';
import type { Car } from '../logistics/types';
import { localValue } from '../sales/pricing';
import { createInitialState, type GameState } from '../state';
import { mkLot } from '../testing/bidKit';

const cfg = balance.contracts;
const vlad = contractTemplateById.get('vladivostok_suv')!;
const at = (s: GameState, ms: number): GameState => ({ ...s, clock: { ...s.clock, gameMs: ms } });
const world = (over: Partial<GameState> = {}): GameState => ({ ...createInitialState('contracts', 0), rank: 6, money: 50_000_000, ...over });
const offer = (over: Partial<Contract> = {}): Contract => ({ id: 'k1', templateId: vlad.id, offeredAtMs: 0, buyByMs: 3 * DAY_MS, accepted: false, deadlineMs: 0, delivered: 0, earned: 0, ...over });
const withContract = (c: Contract, over: Partial<GameState> = {}): GameState => world({ contracts: { list: [c], nextId: 2, lastOfferDay: 0 }, ...over });
/** Свежий внедорожник в России: подходит под заказ Владивостока. */
const suv = (id: string, over: Partial<Car> = {}, grade = '4.5', trueGrade = grade): Car => ({
  id, lot: mkLot({ id, modelId: 'tomowa_ravo', year: 2023, grade, marketPrice: 2_000_000, hidden: { trueGrade, hiddenDefects: [], fraud: null } }),
  price: 1, cost: 2_000_000, boughtAtMs: 0, damage: 0, seized: null, status: 'arrived',
  shipment: { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 100_000, insured: false },
  ...over,
});
const deliver = (s: GameState, carId: string, contractId = 'k1') => applyAction(s, { type: 'contract.deliver', contractId, carId });

describe('данные контрактов', () => {
  it('дилер есть, классы — те, что страна берёт, оценка известна; клиенты крупнее открываются репутацией', () => {
    for (const t of contractTemplates) {
      const dealer = dealerById.get(t.dealerId);
      expect(dealer, t.id).toBeDefined();
      const country = countryById.get(dealer!.countryId)!;
      for (const cls of t.classes) expect(country.wantedClasses, `${t.id}: ${cls}`).toContain(cls);
      expect(balance.lots.gradeOrder).toContain(t.minGrade);
    }
    expect(contractTemplates.some((t) => (t.requires.reputation ?? 0) > 0)).toBe(true);
  });
});

describe('предложения', () => {
  it('до ранга 6 клиентов нет; на ранге 6 — предложение раз в неделю, не больше двух непринятых', () => {
    expect(newOffer({ ...world(), rank: 5 }, 0)).toBeNull();
    const s1 = tickAll(world()).state;
    expect(s1.contracts.list).toHaveLength(1);
    // Через `offerDays` непринятое истекло, а новое — только через неделю после прошлого.
    expect(tickAll(at(s1, (cfg.everyDays - 1) * DAY_MS + 1)).state.contracts.list).toEqual([]);
    expect(tickAll(at(s1, cfg.everyDays * DAY_MS + 1)).state.contracts.list).toHaveLength(1);
    const two = withContract(offer(), { contracts: { list: [offer({ id: 'a', buyByMs: 1e12 }), offer({ id: 'b', templateId: 'bishkek_taxi', buyByMs: 1e12 })], nextId: 3, lastOfferDay: 0 } });
    expect(newOffer(two, 3 * cfg.everyDays)).toBeNull(); // два висят — третьего нет
  });
  it('клиенты за репутацию приходят только с ней; одинаковых контрактов одновременно нет', () => {
    const big = contractTemplates.filter((t) => (t.requires.reputation ?? 0) > 0).map((t) => t.id);
    expect(eligibleTemplates(world()).map((t) => t.id)).not.toEqual(expect.arrayContaining(big));
    // Страны клиентов открыты: юрист, офис, ранг 6.
    const lawyer = { id: 'l', roleId: 'lawyer', level: 1, traits: [], hiredAtMs: 0, trainingUntilMs: null, fatigue: 0, restUntilMs: null };
    const open = (rep: number) => { const w = world({ reputation: rep }); return { ...w, office: { ...w.office, level: 4 }, staff: { ...w.staff, hired: [lawyer] } }; };
    expect(eligibleTemplates(open(0)).length).toBeGreaterThan(1);
    expect(eligibleTemplates(open(0)).map((t) => t.id)).not.toEqual(expect.arrayContaining([big[0]]));
    expect(eligibleTemplates(open(1000)).map((t) => t.id)).toEqual(expect.arrayContaining(big));
    expect(eligibleTemplates(withContract(offer())).map((t) => t.id)).not.toContain(vlad.id);
  });
  it('непринятое предложение истекает без штрафа', () => {
    const s = tickAll(at(withContract(offer(), { contracts: { list: [offer()], nextId: 2, lastOfferDay: 1000 } }), 3 * DAY_MS + 1)).state;
    expect(s.contracts.list).toEqual([]);
    expect(s.reputation).toBe(0);
  });
});

describe('ревью: края контрактов', () => {
  const lawyer = { id: 'l', roleId: 'lawyer', level: 1, traits: [], hiredAtMs: 0, trainingUntilMs: null, fatigue: 0, restUntilMs: null };
  const opened = (c: Contract, over: Partial<GameState> = {}): GameState => {
    const s = withContract(c, over);
    return { ...s, reputation: 1000, office: { ...s.office, level: 4 }, staff: { ...s.staff, hired: [lawyer] } };
  };
  it('страна клиента не впускает машину по возрасту — под контракт её не везут', () => {
    const mombasa = opened(offer({ templateId: 'mombasa_taxi', accepted: true, deadlineMs: 1e12 }));
    const old = mkLot({ modelId: 'tomowa_hiaso', year: 2014, grade: '4', marketPrice: 1_000_000 }); // 12 лет, в Кении — не старше 8
    const fresh = mkLot({ modelId: 'tomowa_hiaso', year: 2021, grade: '4', marketPrice: 1_500_000 });
    expect(contractDestination(mombasa, old)).toBeNull();
    expect(contractDestination(mombasa, fresh)!.countryId).toBe('kenya');
  });
  it('под контракт не набирают лишнего: выигранные неоплаченные лоты и поручения биддеру — тоже в счёт партии', () => {
    const t = contractTemplateById.get('vladivostok_suv')!;
    const lots = Array.from({ length: t.count }, (_, i) => mkLot({ id: `p${i}`, modelId: 'tomowa_ravo', year: 2023, grade: '4.5', marketPrice: 2_000_000 }));
    const purchases = lots.map((lot) => ({ lot, price: 1, cost: 1, wonAtMs: 0 }));
    const s = withContract(offer({ accepted: true, deadlineMs: 1e12 }), { purchases });
    expect(contractDestination(s, mkLot({ id: 'x', modelId: 'tomowa_ravo', year: 2023, grade: '4.5', marketPrice: 2_000_000 }))).toBeNull();
    const orders = lots.map((lot) => ({ lot, limit: 1, placedAtMs: 0 }));
    const s2 = withContract(offer({ accepted: true, deadlineMs: 1e12 }), { bidder: { orders } });
    expect(contractDestination(s2, mkLot({ id: 'x', modelId: 'tomowa_ravo', year: 2023, grade: '4.5', marketPrice: 2_000_000 }))).toBeNull();
  });
  it('забракованную машину клиент второй раз не смотрит: без нового события, и она больше «не подходит»', () => {
    const s = withContract(offer({ accepted: true, deadlineMs: 10 * DAY_MS }), { garage: [suv('lie', {}, '4.5', '3')] });
    const once = deliver(s, 'lie');
    expect(once.events).toContainEqual({ type: 'contract.rejected', contractId: 'k1', carId: 'lie' });
    expect(fitsContract(once.state.garage[0]!, once.state.contracts.list[0]!)).toBe(false);
    expect(deliver(once.state, 'lie').events).toEqual([]);
  });
  it('машину без спроса в стране клиента сдать нельзя (вместо ¥0)', () => {
    // Лендкрузер-легенда не продаётся в Россию (спрос 0), хотя он внедорожник от 4.
    const land = suv('land', { lot: mkLot({ id: 'land', modelId: 'tomowa_landcrusa', year: 2023, grade: '4.5', marketPrice: 2_000_000 }) });
    const s = withContract(offer({ accepted: true, deadlineMs: 10 * DAY_MS }), { garage: [land] });
    expect(fitsContract(land, s.contracts.list[0]!)).toBe(false);
    expect(deliver(s, 'land').state.garage).toHaveLength(1);
  });
  it('пока дилер-посредник пропал, сдать нельзя', () => {
    const s = withContract(offer({ accepted: true, deadlineMs: 10 * DAY_MS }), { garage: [suv('c0')] });
    const gone = { ...s, events: { ...s.events, active: [{ id: 'dealer_vanishes', startMs: 0, endMs: 1e12, target: vlad.dealerId }] } } as GameState;
    expect(deliver(gone, 'c0').state.garage).toHaveLength(1);
  });
});

describe('исполнение', () => {
  it('принять: списан залог, пошёл срок; без денег на залог — нельзя', () => {
    const r = applyAction(withContract(offer()), { type: 'contract.accept', contractId: 'k1' });
    expect(r.state.money).toBe(50_000_000 - vlad.deposit);
    expect(r.state.contracts.list[0]).toMatchObject({ accepted: true, deadlineMs: vlad.days * DAY_MS });
    expect(r.events.map((e) => e.type)).toContain('contract.accepted');
    expect(applyAction(withContract(offer(), { money: vlad.deposit - 1 }), { type: 'contract.accept', contractId: 'k1' }).state.contracts.list[0]!.accepted).toBe(false);
  });

  it('машина по рынку с надбавкой; последняя — залог назад, бонус от выплаченного и репутация', () => {
    const cars = Array.from({ length: vlad.count }, (_, i) => suv(`c${i}`));
    let s = withContract(offer({ accepted: true, deadlineMs: 10 * DAY_MS }), { garage: cars });
    const price = contractPayout(cars[0]!, s.contracts.list[0]!);
    const model = carById.get('tomowa_ravo')!;
    expect(price).toBe(Math.round(localValue(cars[0]!.lot, model, countryById.get('russia')!, '4.5') * (1 + cfg.premium)));
    const money0 = s.money;
    for (let i = 0; i < vlad.count - 1; i++) s = deliver(s, `c${i}`).state;
    expect(s.contracts.list[0]).toMatchObject({ delivered: vlad.count - 1, earned: price * (vlad.count - 1) });
    const last = deliver(s, `c${vlad.count - 1}`);
    expect(last.state.contracts.list).toEqual([]);
    expect(last.state.reputation).toBe(vlad.reputation);
    const bonus = Math.round(price * vlad.count * cfg.bonusShare);
    expect(last.events).toContainEqual({ type: 'contract.done', contractId: 'k1', templateId: vlad.id, bonus, reputation: vlad.reputation });
    expect(last.state.money).toBe(money0 + price * vlad.count + vlad.deposit + bonus); // у Вадима оплата сразу
    expect(last.state.garage).toEqual([]);
  });

  it('не та машина не подходит; завышенную в листе оценку клиент не принимает — машина остаётся', () => {
    const s = withContract(offer({ accepted: true, deadlineMs: 10 * DAY_MS }), { garage: [suv('old', { lot: { ...suv('old').lot, year: 2012 } }), suv('lie', {}, '4.5', '3'), suv('mn', { shipment: { ...suv('mn').shipment!, countryId: 'mongolia' } })] });
    expect(fitsContract(s.garage[0]!, s.contracts.list[0]!)).toBe(false); // старше 6 лет
    expect(fitsContract(s.garage[2]!, s.contracts.list[0]!)).toBe(false); // не в той стране
    const r = deliver(s, 'lie');
    expect(r.events).toContainEqual({ type: 'contract.rejected', contractId: 'k1', carId: 'lie' });
    expect(r.events.some((e) => e.type === 'car.sold')).toBe(false);
    expect(r.state.garage.map((c) => c.id)).toContain('lie');
    expect(r.state.contracts.list[0]!.delivered).toBe(0);
  });

  it('срок вышел: контракт сорван — залог не вернётся, репутации теряется столько, сколько он дал бы (не ниже нуля)', () => {
    const s = withContract(offer({ accepted: true, deadlineMs: DAY_MS }), { reputation: 100 });
    const r = tickAll(at(s, DAY_MS + 1));
    expect(r.state.contracts.list.some((c) => c.id === 'k1')).toBe(false);
    expect(r.state.reputation).toBe(100 - vlad.reputation);
    expect(r.events).toContainEqual({ type: 'contract.failed', contractId: 'k1', templateId: vlad.id, reputation: vlad.reputation });
    expect(tickAll(at({ ...s, reputation: 5 }, DAY_MS + 1)).state.reputation).toBe(0);
  });
});
