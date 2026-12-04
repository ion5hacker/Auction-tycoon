import { STATE_VERSION } from '../core/state';

/** Сцены шагов обучения на момент v30 (миграция не должна зависеть от будущих данных). */
const TUTORIAL_SCENES = ['tutorial_first_bid', 'tutorial_win_lot', 'tutorial_pay_lot', 'tutorial_ship_car', 'tutorial_wait_ship', 'tutorial_sell_car'];

/**
 * Миграции сейвов. Ключ — версия, ИЗ которой мигрируем: migrations[1] делает v1 → v2.
 * Изменил GameState → подними STATE_VERSION, добавь миграцию и тест. Старые функции не трогай.
 */
export type Migration = (data: Record<string, unknown>) => Record<string, unknown>;
export type MigrationMap = Record<number, Migration>;

export const migrations: MigrationMap = {
  // v47 -> v48: крупные контракты — ни одного, первое предложение придёт, как только они откроются.
  47: (d) => ({ ...d, contracts: { list: [], nextId: 1, lastOfferDay: -1000 } }),
  // v46 -> v47: открытки Гэна после финала — день последней ещё не отмечен (отсчёт начнётся со следующего тика после финала).
  46: (d) => ({ ...d, story: { ...((d.story as Rec | undefined) ?? { seen: [], queue: [] }), postcardDay: null } }),
  // v1 -> v2: живые торги и покупки.
  1: (d) => ({ ...d, bidding: { session: null, results: {} }, purchases: [] }),
  // v2 -> v3: у идущей сессии появляется автоставка (по умолчанию выключена).
  2: (d) => {
    const bidding = d.bidding as { session: Record<string, unknown> | null };
    return { ...d, bidding: { ...bidding, session: bidding.session && { ...bidding.session, autoBid: null } } };
  },
  // v3 -> v4: склад (оплаченные машины и их отправки).
  3: (d) => ({ ...d, garage: [] }),
  // v4 -> v5: продажи дилерам, журнал сделок и книга учёта.
  4: (d) => ({ ...d, sales: { offers: {}, journal: [], stats: { deals: 0, profit: 0 } }, ledger: [] }),
  // v5 -> v6: штат (сотрудники, зарплата).
  5: (d) => ({ ...d, staff: { hired: [], hiredTotal: 0, paidThroughDay: -1 } }),
  // v6 -> v7: очередь поручений биддеру.
  6: (d) => ({ ...d, bidder: { orders: [] } }),
  // v7 -> v8: у снимков лотов (торги, покупки, склад, поручения) появляются замечания инспектора.
  7: addRemarksToLots,
  // v8 -> v9: офис (уровень, мебель, аренда); у всех начальный «стол в апачи».
  // v9 -> v10: перки (ни одного куплено; опыт и уровень уже были в состоянии).
  // v10 -> v11: кредиты (долгов нет).
  // v11 -> v12: у рейсов появились порт и перевозчик (старым — Тояма и стандартный перевозчик).
  // v12 -> v13: у машин появилось повреждение при перевозке (старые — целые).
  // v13 -> v14: курсы валют; открытые предложения дилеров (были в иенах) сбрасываются, старые сделки — в иенах по курсу 1.
  // v14 -> v15: доверие дилеров (ни у кого нет) и ожидаемые оплаты (нет).
  14: (d) => ({ ...d, trust: {}, receivables: [] }),
  // v15 -> v16: заказы дилеров (открытых нет; генерация начнётся с ближайшего дня).
  // v16 -> v17: у заказов появились вид, лот, бюджет, комиссия, аванс; старые — «по описанию», принятые.
  // v17 -> v18: залы (вступление за взнос); у всех открыт первый зал.
  // v18 -> v19: мировые события (ничего не идёт).
  // v19 -> v20: ежедневные задания (набор появится в ближайший день).
  // v20 -> v21: соперники (счёт 0:0).
  // v21 -> v22: обучение; кто уже продавал машины, в нём не нуждается.
  // v22 -> v23: заявки в тендерных залах (нет).
  // v23 -> v24: свои склады в портах (нет).
  // v24 -> v25: свои суда (нет).
  // v25 -> v26: филиалы (нет).
  // v45 -> v46: итоги дня штата по видам дел и лента последних дел (пусто).
  45: (d) => ({ ...d, crew: { ...((d.crew as Rec | undefined) ?? { day: -1, done: {} }), work: { order: 0, pay: 0, ship: 0, sell: 0, repay: 0 }, log: [] } }),
  // v44 -> v45: контейнеры (в сборке нет ни одного).
  44: (d) => ({ ...d, containers: { open: [], nextId: 1 } }),
  // v43 -> v44: хранение. Машины на складе и прибывшие начинают простой с момента загрузки сейва — без счёта задним числом.
  43: (d) => {
    const now = Number((d.clock as Rec | undefined)?.gameMs ?? 0);
    const garage = ((d.garage as Rec[] | undefined) ?? []).map((c) => (c.status === 'in_garage' || c.status === 'arrived' ? { ...c, idleSinceMs: now } : c));
    return { ...d, garage };
  },
  // v42 -> v43: штат работает сам — счётчики дел за день; задания у сотрудников необязательны (у старых их нет).
  42: (d) => ({ ...d, crew: { day: -1, done: {} } }),
  // v41 -> v42: банкротство (компания жива; если она уже в тупике, первый тик это заметит).
  41: (d) => ({ ...d, bankruptcy: null }),
  // v40 -> v41: гараж-коллекция (пустая) и достижения. Рекорды восстанавливаются из журнала продаж, какой он есть
  // (журнал ограничен — старые сделки не попадут); выполненные цели засчитаются на первом же событии.
  40: (d) => ({ ...d, collection: { cars: [] }, achievements: recordsFromJournal(((d.sales as { journal?: Rec[] } | undefined)?.journal) ?? []) }),
  // v39 -> v40: соперники с кошельком и памятью. Старые победы все были на глазах игрока — это «увёл у тебя»;
  // кошелёк — стартовый на момент v40, пополнение начнётся со следующего тика.
  39: (d) => {
    if (d.rivals && typeof d.rivals === 'object' && 'stats' in d.rivals) return d; // уже в новом формате
    const old = (d.rivals as Record<string, { wins: number; spent: number }>) ?? {};
    const stats = Object.fromEntries(
      Object.entries(old).map(([id, s]) => [id, { wins: s.wins, spent: s.spent, taken: s.wins, beaten: 0, budget: RIVAL_BUDGET_V40[id] ?? 0 }]),
    );
    return { ...d, rivals: { stats, day: -1, recent: [] } };
  },
  // v38 -> v39: ремонт машин; у старых машин его нет (поле необязательное) — формат совместим.
  38: (d) => d,
  // v37 -> v38: у действующих мировых событий может быть цель (дилер, сотрудник); у старых её нет — формат совместим.
  37: (d) => d,
  // v36 -> v37: обучение запоминает пройденные шаги; у старых сейвов 0 — первый тик досчитает по состоянию.
  36: (d) => ({ ...d, tutorial: { reached: 0, ...(d.tutorial as Rec) } }),
  // v35 -> v36: долг перемотки часов (T9) — у старых сейвов нулевой.
  35: (d) => ({ ...d, clock: { rewindDebtMs: 0, ...(d.clock as Rec) } }),
  // v34 -> v35: выгорание — у сотрудников усталость 0 и нет отпуска, у штата пустой счётчик нагрузки дня.
  34: (d) => {
    const staff = d.staff as Rec;
    const hired = ((staff.hired as Rec[]) ?? []).map((e) => ({ fatigue: 0, restUntilMs: null, ...e }));
    return { ...d, staff: { load: { day: -1, lots: 0, overdue: 0 }, ...staff, hired } };
  },
  // v33 -> v34: обучение сотрудников — никто не учится.
  33: (d) => {
    const staff = d.staff as Rec;
    return { ...d, staff: { ...staff, hired: ((staff.hired as Rec[]) ?? []).map((e) => ({ trainingUntilMs: null, ...e })) } };
  },
  // v32 -> v33: арест на таможне — у машин на складе поле `seized` (никто не задержан).
  32: (d) => ({ ...d, garage: ((d.garage as Rec[]) ?? []).map((c) => ({ seized: null, ...c })) }),
  // v31 -> v32: у лотов — подвох (у старых нет), у рейсов — страховка (у старых нет).
  31: (d) => {
    const fixed = addFraudToLots(d) as Rec;
    return { ...fixed, garage: ((fixed.garage as Rec[]) ?? []).map((c) => (c.shipment ? { ...c, shipment: { insured: false, ...(c.shipment as Rec) } } : c)) };
  },
  // v30 -> v31: насыщение рынка (ничего ещё не завезено: прошлые продажи рынок «забыл»).
  30: (d) => ({ ...d, market: { stock: {} } }),
  // v29 -> v30: сюжет. Начатая игра пролог не показывает (он для новой); обучение — как раньше: отказался — без сцен,
  // иначе сцену получит только текущий шаг (пройденные шаги уже не текущие, а событийные сцены ловят только новые события).
  29: (d) => {
    const tutorialSkipped = (d.tutorial as { skipped?: boolean } | undefined)?.skipped === true;
    const started = ((d.clock as { gameMs?: number } | undefined)?.gameMs ?? 0) > 0;
    const seen = [...(started ? ['prologue'] : []), ...(tutorialSkipped ? TUTORIAL_SCENES : [])];
    return { ...d, story: { seen, queue: [] } };
  },
  // v28 -> v29: бесплатный лимит игрока убран (автоторги — услуга биддера): у торгов игрока автоставка снимается.
  28: (d) => {
    const b = d.bidding as { sessions: Rec[]; results: unknown };
    return { ...d, bidding: { ...b, sessions: b.sessions.map((s) => (s.by === 'player' ? { ...s, autoBid: null } : s)) } };
  },
  // v27 -> v28: несколько торгов сразу: идущая сессия → список из одной; у торгов и итогов — кто начал (до v28 — игрок).
  27: (d) => {
    const b = d.bidding as { session: Rec | null; results: Record<string, Rec> };
    const sessions = b.session ? [{ by: 'player', dropped: false, ...b.session }] : [];
    const results = Object.fromEntries(Object.entries(b.results).map(([id, r]) => [id, { by: 'player', ...r }]));
    return { ...d, bidding: { sessions, results } };
  },
  // v26 -> v27: у покупок убран флаг `paid` (всегда был false: оплаченные машины уходят в склад).
  26: (d) => ({ ...d, purchases: ((d.purchases as Rec[]) ?? []).map(({ paid: _paid, ...p }) => p) }),
  25: (d) => ({ ...d, branches: { owned: [], paidThroughDay: -1 } }),
  24: (d) => ({ ...d, fleet: { owned: [], paidThroughDay: -1 } }),
  23: (d) => ({ ...d, warehouses: { owned: [], paidThroughDay: -1 } }),
  22: (d) => ({ ...d, tenders: { bids: [] } }),
  21: (d) => ({ ...d, tutorial: { skipped: ((d.sales as { stats?: { deals?: number } } | undefined)?.stats?.deals ?? 0) > 0 } }),
  20: (d) => ({ ...d, rivals: {} }),
  19: (d) => ({ ...d, quests: { day: -1, active: [] } }),
  18: (d) => ({ ...d, events: { active: [], generatedThroughDay: -1 } }),
  17: (d) => ({ ...d, halls: { joined: ['tokyo_central'] } }),
  16: (d) => {
    const orders = d.orders as { open: Rec[] };
    return { ...d, orders: { ...orders, open: orders.open.map((o) => ({ kind: 'desc', lot: null, budget: 0, commission: 0, accepted: true, advance: 0, buyByMs: o.deadlineMs, ...o })) } };
  },
  15: (d) => ({ ...d, orders: { open: [], nextId: 1, generatedThroughDay: -1 } }),
  13: (d) => {
    const rates = { JPY: 1, RUB: 1.6, MNT: 0.045, KGS: 1.7, NZD: 90 };
    const sales = d.sales as { offers: unknown; journal: Record<string, unknown>[] };
    return {
      ...d,
      sales: { ...sales, offers: {}, journal: sales.journal.map((j) => ({ currency: 'JPY', local: j.salePrice, rate: 1, fxEffect: 0, ...j })) },
      fx: { rates, prev: rates, paidThroughDay: Math.max(0, Math.floor(((d.clock as { gameMs: number }).gameMs ?? 0) / (20 * 60_000))) },
    };
  },
  12: (d) => ({ ...d, garage: ((d.garage as Record<string, unknown>[]) ?? []).map((c) => ({ damage: 0, ...c })) }),
  11: (d) => ({
    ...d,
    garage: ((d.garage as Record<string, unknown>[]) ?? []).map((c) => (c.shipment ? { ...c, shipment: { portId: 'toyama', carrierId: 'tokai_line', ...(c.shipment as object) } } : c)),
  }),
  10: (d) => ({ ...d, loans: { items: [], taken: 0, paidThroughDay: -1 } }),
  9: (d) => ({ ...d, perks: { owned: [] } }),
  8: (d) => ({ ...d, office: { level: 1, furniture: [], paidThroughDay: -1 } }),
};

type Rec = Record<string, unknown>;

/** Стартовые кошельки соперников на момент v40 (миграция не зависит от будущих данных). */
const RIVAL_BUDGET_V40: Record<string, number> = { tanaka_trade: 6_000_000, mori_motors: 10_000_000, kobayashi_auto: 3_000_000 };
const withRemarks = (lot: unknown): unknown => (lot && typeof lot === 'object' ? { remarks: [], ...(lot as Rec) } : lot);

/** v7 → v8: во всех сохранённых снимках лотов — пустой список замечаний (старые лоты замечаний не имели). */
function addRemarksToLots(d: Rec): Rec {
  const bidding = d.bidding as { session: Rec | null; results: Record<string, Rec> };
  const session = bidding.session && { ...bidding.session, lot: withRemarks(bidding.session.lot) };
  const results = Object.fromEntries(
    Object.entries(bidding.results).map(([id, r]) => [
      id,
      r.negotiation ? { ...r, negotiation: { ...(r.negotiation as Rec), lot: withRemarks((r.negotiation as Rec).lot) } } : r,
    ]),
  );
  const withLot = (list: unknown) => ((list as Rec[]) ?? []).map((x) => ({ ...x, lot: withRemarks(x.lot) }));
  return {
    ...d,
    bidding: { ...bidding, session, results },
    purchases: withLot(d.purchases),
    garage: withLot(d.garage),
    bidder: { ...(d.bidder as Rec), orders: withLot((d.bidder as Rec).orders) },
  };
}

/** v40 → v41: статистика из журнала продаж (новые сделки — в начале журнала). */
function recordsFromJournal(journal: Rec[]): Rec {
  const recs = [...journal].reverse().map((j) => ({ carId: String(j.carId), modelId: String(j.modelId), countryId: String(j.countryId), profit: Math.round(Number(j.profit)) }));
  const best = recs.reduce<(typeof recs)[number] | null>((b, r) => (!b || r.profit > b.profit ? r : b), null);
  const worst = recs.reduce<(typeof recs)[number] | null>((w, r) => (r.profit < 0 && (!w || r.profit < w.profit) ? r : w), null);
  const uniq = (xs: string[]) => [...new Set(xs)];
  return { done: [], legacyDone: false, best, worst, models: uniq(recs.map((r) => r.modelId)), countries: uniq(recs.map((r) => r.countryId)) };
}

/** v31 → v32: во всех снимках лотов (где бы они ни лежали в сейве) — `hidden.fraud = null`. Обходит всё дерево. */
function addFraudToLots(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(addFraudToLots);
  if (!v || typeof v !== 'object') return v;
  const o = Object.fromEntries(Object.entries(v as Rec).map(([k, x]) => [k, addFraudToLots(x)])) as Rec;
  const hidden = o.hidden as Rec | undefined;
  if (hidden && typeof hidden === 'object' && 'trueGrade' in hidden && !('fraud' in hidden)) o.hidden = { ...hidden, fraud: null };
  return o;
}

export class SaveVersionError extends Error {}

export function migrate(
  data: unknown,
  target: number = STATE_VERSION,
  map: MigrationMap = migrations,
): Record<string, unknown> {
  if (typeof data !== 'object' || data === null) throw new SaveVersionError('save is not an object');
  let cur = data as Record<string, unknown>;
  let v = cur.version;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) throw new SaveVersionError('save has no valid version');
  if (v > target) throw new SaveVersionError(`save v${v} is newer than game v${target}`);
  while (v < target) {
    const step = map[v];
    if (!step) throw new SaveVersionError(`no migration from v${v}`);
    cur = { ...step(cur), version: v + 1 };
    v += 1;
  }
  return cur;
}
