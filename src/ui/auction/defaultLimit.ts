import type { Lot } from '../../core/lots/types';
import { roundUp } from '../../core/round';
import type { AuctionHall } from '../../schemas/auctions';

/** Starting amount for a bidder order or a tender bid: start price × 1.3, rounded up to the hall's bid step. */
export const defaultLimit = (lot: Lot, hall: AuctionHall): number => roundUp(lot.startPrice * 1.3, hall.bidStep);
