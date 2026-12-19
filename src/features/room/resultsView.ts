import type { PublicPlayer, RoomSnapshot } from "../../../shared/protocol/snapshot";

/** What decides a place: challenges finished first, then fewer passes, then fewer skips. */
const scoreOf = (player: PublicPlayer): readonly number[] => [player.stats.done, -player.stats.passed, -player.stats.skipped];
const sameScore = (a: PublicPlayer, b: PublicPlayer): boolean => scoreOf(a).every((value, index) => value === scoreOf(b)[index]);

/** Players ranked best first; players with the same score keep seat order. */
export function rankPlayers(players: readonly PublicPlayer[]): PublicPlayer[] {
  return [...players].sort((a, b) => {
    const [x, y] = [scoreOf(a), scoreOf(b)];
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return (y[i] as number) - (x[i] as number);
    return a.seat - b.seat;
  });
}

/** The place of each ranked player: equal scores share a place, and the next place skips (1, 1, 3). */
export function placesOf(ranked: readonly PublicPlayer[]): number[] {
  return ranked.map((player, index) => {
    let first = index;
    while (first > 0 && sameScore(ranked[first - 1] as PublicPlayer, player)) first -= 1;
    return first + 1;
  });
}

/** Everyone sharing first place. Empty when nobody finished a single challenge, so nobody is crowned for nothing. */
export function winnersOf(players: readonly PublicPlayer[]): PublicPlayer[] {
  const ranked = rankPlayers(players);
  const top = ranked[0];
  if (top === undefined || top.stats.done === 0) return [];
  return ranked.filter((player) => sameScore(player, top));
}

const MEDALS = ["🥇", "🥈", "🥉"] as const;
export const medalFor = (place: number): string | null => MEDALS[place - 1] ?? null;

/** "Riya", "Riya and Aman", "Riya, Aman and Zoya". */
export function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** The plain-text summary people paste into a chat. */
export function shareText(room: RoomSnapshot): string {
  const ranked = rankPlayers(room.players);
  const places = placesOf(ranked);
  const winners = winnersOf(room.players);
  const headline = winners.length === 0 ? "Nobody won this time" : `${joinNames(winners.map((player) => player.nickname))} ${winners.length === 1 ? "wins" : "win"}!`;
  const lines = ranked.map((player, index) => `${medalFor(places[index] as number) ?? `${places[index]}.`} ${player.nickname}: ${player.stats.done} done`);
  return ["Truth or Dare results", headline, `${room.progress.played} turns played`, "", ...lines].join("\n");
}
