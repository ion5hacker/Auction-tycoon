import type { Lot } from '../lots/types';

export interface Shipment {
  countryId: string;
  portId: string;
  carrierId: string;
  departedAtMs: number;
  arrivesAtMs: number;
  /** Перегон + портовый сбор + фрахт, уплачено при отправке. */
  fee: number;
  /** Груз застрахован (v32): премия входит в `fee`, повреждение в пути возмещается деньгами. */
  insured: boolean;
  /** Хранение в Японии, оплаченное при отправке (v44): входит в итог сделки. */
  storage?: number;
}

export type CarStatus = 'in_garage' | 'shipping' | 'arrived';

/** Оплаченная машина: склад → судно → страна клиента. */
export interface Car {
  /** Совпадает с lot.id. */
  id: string;
  /** Снимок лота, включая истинное состояние (оно нужно продаже). */
  lot: Lot;
  /** Ставка и полная стоимость покупки (со сборами). */
  price: number;
  cost: number;
  boughtAtMs: number;
  /** Повреждение при перевозке: доля цены продажи, которую машина теряет (0 — целая). */
  damage: number;
  status: CarStatus;
  shipment: Shipment | null;
  /** Задержана таможней (v33): до какого момента и штраф за немедленный выпуск; null — свободна. Продать нельзя, пока задержана. */
  seized: { untilMs: number; fine: number } | null;
  /** В ремонте (v39): что делают и до какого момента; нет — свободна. Отправить и продать нельзя, пока в ремонте. */
  repair?: CarRepair;
  /** С какого момента машина стоит без дела (v44): оплачена на склад или прибыла. Хранение — core/storage/info.ts. */
  idleSinceMs?: number;
}

/** Ремонт машины: `grade` — подготовка на складе (оценка на шаг выше), `damage` — устранение повреждения в пути. */
export interface CarRepair {
  kind: 'grade' | 'damage';
  untilMs: number;
}
