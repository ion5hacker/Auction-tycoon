import type { Lot } from '../lots/types';

/** Поручение биддеру: торговать этот лот до `limit`. Снимок лота самодостаточен. */
export interface BidderOrder {
  lot: Lot;
  /** Максимальная ставка (без сборов), кратна шагу зала. */
  limit: number;
  placedAtMs: number;
}

export interface BidderState {
  orders: BidderOrder[];
}
