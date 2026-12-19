import type { PublicPlayer, RoomSnapshot } from "../../../shared/protocol/snapshot";

/** Players ranked for the results: most dares and truths finished first, then fewest passes, then seat order. */
export function rankPlayers(players: readonly PublicPlayer[]): PublicPlayer[] {
  return [...players].sort((a, b) => b.stats.done - a.stats.done || a.stats.passed - b.stats.passed || a.seat - b.seat);
}

/** The plain-text summary people paste into a chat: who did the most, and how long the game was. */
export function shareText(room: RoomSnapshot): string {
  const ranked = rankPlayers(room.players);
  const lines = ranked.map((player, index) => `${index + 1}. ${player.nickname}: ${player.stats.done} done`);
  return ["Truth or Dare results", `${room.progress.played} turns played`, ...lines].join("\n");
}
