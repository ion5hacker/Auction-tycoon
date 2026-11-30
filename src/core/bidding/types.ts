import type { Lot } from '../lots/types';

export interface Npc {
  id: string;
  /** Максимум, который готов заплатить, йены. */
  limit: number;
  /** 0 — осторожный, 1 — агрессивный (быстрее реагирует). */
  aggression: number;
  /** Игровое время следующей ставки; null — ждёт или вышел из торгов. */
  nextBidAt: number | null;
}

/** Что платит покупатель сверх ставки; снимок параметров зала и ранга на момент начала торгов. */
export interface CostParams {
  flat: number;
  rate: number;
  recycle: number;
  /** Комиссия посредника (доля от ставки); 0 с собственной аккредитацией. */
  commission: number;
}

/** Идущие торги по одному лоту. Самодостаточны: хранят снимок лота и свой ГСЧ. */
export interface LiveSession {
  lot: Lot;
  bidStep: number;
  /** Каждая ставка поднимает дедлайн минимум до «сейчас + resetMs». */
  resetMs: number;
  costs: CostParams;
  /** Текущая цена: стартовая, пока ставок нет. */
  price: number;
  /** 'player', id NPC или null, пока ставок нет. */
  leader: string | null;
  bids: number;
  startedAtMs: number;
  endsAtMs: number;
  npcs: Npc[];
  rng: number;
}

export type LotStatus = 'won' | 'lost' | 'unsold' | 'reserve_not_met';

export interface LotResult {
  status: LotStatus;
  price: number;
  leader: string | null;
  endedAtMs: number;
}

/** Выигранная машина. Оплата, склад и доставка — следующие задачи Этапа 1. */
export interface Purchase {
  /** Полный снимок лота, включая истинное состояние. */
  lot: Lot;
  price: number;
  /** Ставка + сборы + рисайкл + комиссия. */
  cost: number;
  paid: boolean;
  wonAtMs: number;
}

export interface BiddingState {
  session: LiveSession | null;
  /** Итоги лотов по lot.id; повторно торговать закрытый лот нельзя. */
  results: Record<string, LotResult>;
}
