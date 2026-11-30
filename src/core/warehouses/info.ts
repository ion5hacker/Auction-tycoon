import { warehouseById } from '../../data';
import type { Effect } from '../../schemas/common';
import type { GameState } from '../state';

/** Источник эффектов для core/effects.ts: каждый свой склад действует в своём порту. */
export const warehouseEffects = (state: GameState): Effect[] =>
  state.warehouses.owned.flatMap((id) => {
    const w = warehouseById.get(id);
    return w ? w.effects.map((e) => ({ ...e, port: w.portId })) : [];
  });

/** Есть ли свой склад в порту. */
export const hasWarehouseAt = (state: GameState, portId: string): boolean => state.warehouses.owned.some((id) => warehouseById.get(id)?.portId === portId);

/** Сколько аренды склады стоят в день. */
export const warehouseRentPerDay = (state: GameState): number => state.warehouses.owned.reduce((sum, id) => sum + (warehouseById.get(id)?.rentPerDay ?? 0), 0);
