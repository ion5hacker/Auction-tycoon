/** Предложение дилера по машине, пока идёт торг. Потолок (`ceiling`) игроку не показывается. */
export interface SaleOffer {
  carId: string;
  dealerId: string;
  /** Валюта торга (валюта страны); `offer` и `ceiling` — в её единицах. */
  currency: string;
  /** Текущее предложение дилера. */
  offer: number;
  /** Дальше этой суммы дилер не платит. Скрыт от UI. */
  ceiling: number;
  /** Дилер нашёл расхождение с аукционным листом (скрытое состояние). */
  found: boolean;
  roundsLeft: number;
  expiresAtMs: number;
  rng: number;
}

/** Деньги за проданную машину, которые дилер заплатит позже (задержка оплаты — характер дилера). */
export interface Receivable {
  carId: string;
  dealerId: string;
  /** Сумма в иенах (курс уже применён в момент продажи). */
  amount: number;
  dueAtMs: number;
  /** Хранение, которое удержится из оплаты (v44). */
  storage?: number;
}

/** Строка книги учёта: деньги, ушедшие или пришедшие по машине. */
export interface LedgerEntry {
  atMs: number;
  kind: 'purchase' | 'freight' | 'sale' | 'salary' | 'office' | 'interest' | 'loan' | 'storage';
  /** Со знаком: расход отрицательный. */
  amount: number;
  carId: string;
}

/** Сделка в журнале продаж. */
export interface Deal {
  carId: string;
  modelId: string;
  dealerId: string;
  countryId: string;
  soldAtMs: number;
  /** Выручка в иенах по курсу на момент продажи (курс не фиксируется заранее). */
  salePrice: number;
  currency: string;
  /** Сколько заплатил дилер в своей валюте. */
  local: number;
  /** Курс на момент продажи, иен за единицу валюты. */
  rate: number;
  /** Вклад курса: выручка минус то, что было бы по базовому курсу, иены (+ выиграл, − потерял). */
  fxEffect: number;
  /** Полная стоимость покупки со сборами и фрахт. */
  cost: number;
  freight: number;
  /** Хранение, удержанное из выручки (v44; у старых сделок нет). */
  storage?: number;
  profit: number;
}

export interface SalesStats {
  deals: number;
  profit: number;
}

export interface SalesState {
  offers: Record<string, SaleOffer>;
  journal: Deal[];
  stats: SalesStats;
}

export interface DaySummary {
  day: number;
  purchases: number;
  freight: number;
  salaries: number;
  /** Аренда, апгрейд офиса, мебель. */
  office: number;
  /** Проценты по кредитам. */
  interest: number;
  /** Хранение машин сверх бесплатных дней. */
  storage: number;
  /** Кредитные деньги за день: взято минус возвращено. В «итого» не входят: это долг, а не доход. */
  loans: number;
  revenue: number;
  /** Деньги за день: выручка минус расходы. */
  net: number;
}

/** Заказ дилера по описанию: «класс, оценка от N, фиксированная цена, до срока». */
export interface Order {
  id: string;
  dealerId: string;
  carClass: string;
  minGrade: string;
  price: number;
  createdAtMs: number;
  deadlineMs: number;
  kind: 'desc' | 'lot';
  /** Конкретный лот (для kind 'lot'). */
  lot: { id: string; hallId: string; number: number; modelId: string } | null;
  /** Максимум затрат, который дилер возместит, иены (0 — для заказа по описанию). */
  budget: number;
  commission: number;
  accepted: boolean;
  /** Полученный аванс, иены. */
  advance: number;
  /** До какого момента заказ можно принять (для 'desc' равен сроку). */
  buyByMs: number;
}

export interface OrdersState {
  open: Order[];
  nextId: number;
  /** Последний игровой день, на который заказы уже генерировались. */
  generatedThroughDay: number;
}
