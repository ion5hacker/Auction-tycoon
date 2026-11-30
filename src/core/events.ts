/** События — единственный способ общения систем друг с другом. */
export type GameEvent =
  | { type: 'lot.won'; lotId: string }
  | { type: 'ship.arrived'; shipId: string }
  | { type: 'money.changed'; delta: number };

export type GameEventType = GameEvent['type'];
