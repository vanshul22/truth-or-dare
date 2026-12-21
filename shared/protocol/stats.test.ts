import { describe, expect, it } from "vitest";
import { REACTION_EMOJI } from "../game/chat";
import { buildReport, emojiIn, istDay, recentDays, STAT_METRIC, type StatRow } from "./stats";

const FIRE = "🔥";
const LAUGH = "😂";
const row = (day: string, metric: StatRow["metric"], count: number, key = ""): StatRow => ({ day, metric, key, count });

describe("istDay", () => {
  it("is the calendar day in India", () => {
    expect(istDay(Date.parse("2026-12-21T18:29:59Z"))).toBe("2026-12-21");
    expect(istDay(Date.parse("2026-12-21T18:30:00Z"))).toBe("2026-12-22");
    expect(istDay(Date.parse("2026-12-31T20:00:00Z"))).toBe("2027-01-01");
  });
});

describe("recentDays", () => {
  it("lists the days newest first, across a month end", () => {
    expect(recentDays("2026-03-02", 4)).toEqual(["2026-03-02", "2026-03-01", "2026-02-28", "2026-02-27"]);
  });
});

describe("emojiIn", () => {
  it("finds the symbols and nothing else", () => {
    expect(emojiIn("so funny 😂😂 and ❤️ ok")).toEqual(["😂", "😂", "❤️"]);
    expect(emojiIn("no symbols here, just 123 #tag")).toEqual([]);
  });
  it("keeps a skin tone or a joined emoji as one symbol", () => {
    expect(emojiIn("👍🏽")).toEqual(["👍🏽"]);
    expect(emojiIn("👨‍👩‍👧")).toEqual(["👨‍👩‍👧"]);
  });
  it("looks at only the first few in a message, so a wall of emoji counts for little", () => {
    expect(emojiIn("😂".repeat(50))).toHaveLength(10);
  });
});

describe("buildReport", () => {
  const today = "2026-12-22";
  it("shows every day of the window, with zeros for quiet days", () => {
    const report = buildReport([], today, 3);
    expect(report.days.map((day) => day.day)).toEqual(["2026-12-22", "2026-12-21", "2026-12-20"]);
    expect(report.days.every((day) => day.rooms === 0 && day.reactions === 0)).toBe(true);
  });
  it("adds counts to the right day and ignores days outside the window", () => {
    const report = buildReport(
      [row(today, STAT_METRIC.ROOMS, 2, "remote"), row(today, STAT_METRIC.ROOMS, 1, "local"), row(today, STAT_METRIC.JOINS, 7), row("2026-12-21", STAT_METRIC.GAMES_STARTED, 3), row("2026-12-21", STAT_METRIC.PLAYERS_IN_GAMES, 12), row("2026-01-01", STAT_METRIC.ROOMS, 99)],
      today,
      2,
    );
    expect(report.days[0]).toMatchObject({ rooms: 3, joins: 7 });
    expect(report.days[1]).toMatchObject({ gamesStarted: 3, playersInGames: 12 });
  });
  it("lists every reaction emoji, most used first, and names the ones nobody used", () => {
    const report = buildReport([row(today, STAT_METRIC.REACTIONS, 5, FIRE), row(today, STAT_METRIC.REACTIONS, 2, LAUGH), row("2026-12-21", STAT_METRIC.CHAT_EMOJI, 9, "🎉")], today, 7);
    expect(report.emoji.map((entry) => entry.emoji).slice(0, 3)).toEqual(["🎉", FIRE, LAUGH]);
    expect(report.emoji.find((entry) => entry.emoji === FIRE)).toMatchObject({ reactions: 5, inChat: 0 });
    expect(report.unusedReactions).toEqual(REACTION_EMOJI.filter((symbol) => symbol !== FIRE && symbol !== LAUGH));
    expect(report.days[0]!.reactions).toBe(7);
  });
  it("says none are unused when every reaction was used", () => {
    const rows = REACTION_EMOJI.map((symbol) => row(today, STAT_METRIC.REACTIONS, 1, symbol));
    expect(buildReport(rows, today, 1).unusedReactions).toEqual([]);
  });
});
