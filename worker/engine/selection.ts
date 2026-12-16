import { SELECTION_MODE } from "@shared/game/enums";
import { pickOne, type Rng } from "@shared/game/rng";
import { bySeat, isOnline } from "./state";
import type { Player, RoomState } from "./types";

/** Players who can be picked right now: connected (or controlled by a connected device), in seat order. */
export function eligibleTargets(state: RoomState): Player[] {
  return bySeat(state.players.filter((player) => isOnline(state, player)));
}

export type SelectionOptions = {
  /** Players rejected by Re-spin earlier in this turn. */
  excludedIds: readonly string[];
  /** Turn-wise: the seat after which to continue (null = start from the first seat). */
  afterSeat: number | null;
};

/**
 * Picks who plays next, or null if nobody is eligible.
 * - Turn-wise: the next eligible seat after `afterSeat`, wrapping around; offline seats are skipped.
 * - Random: uniform among eligible players, avoiding the previous target when "avoid repeat"
 *   is on and someone else is available.
 */
export function chooseTarget(state: RoomState, rng: Rng, options: SelectionOptions): Player | null {
  let pool = eligibleTargets(state).filter((player) => !options.excludedIds.includes(player.id));
  if (pool.length === 0) return null;

  if (state.settings.selection === SELECTION_MODE.TURNWISE) {
    const after = options.afterSeat;
    return pool.find((player) => after === null || player.seat > after) ?? (pool[0] as Player);
  }

  const last = state.cursor.lastTargetId;
  if (state.settings.avoidRepeat && last !== null && pool.length > 1) {
    const others = pool.filter((player) => player.id !== last);
    if (others.length > 0) pool = others;
  }
  return pickOne(rng, pool);
}
