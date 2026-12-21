import { REACTION_EMOJI } from "../game/chat";
import type { ValueOf } from "../game/enums";

/**
 * Usage numbers for the owner (ADR-032). They are counts only: no message text, nickname, room code or anything
 * that points at a person is ever recorded. This file has no Zod import so the admin page can use it in the browser.
 */

/** What is counted. `key` says which kind: a room mode for ROOMS, an emoji for REACTIONS and CHAT_EMOJI, empty otherwise. */
export const STAT_METRIC = {
  ROOMS: "rooms",
  JOINS: "joins",
  GAMES_STARTED: "games-started",
  PLAYERS_IN_GAMES: "players-in-games",
  GAMES_ENDED: "games-ended",
  CHAT_MESSAGES: "chat-messages",
  REACTIONS: "reactions",
  CHAT_EMOJI: "chat-emoji",
} as const;
export type StatMetric = ValueOf<typeof STAT_METRIC>;

export const STAT_NO_KEY = "";
/** Days kept, and the most days one report covers. */
export const STATS_RETENTION_DAYS = 90;
export const STATS_DEFAULT_DAYS = 14;
/** Different emoji tracked per day in chat text, so a flood of odd symbols cannot grow the table without limit. */
export const CHAT_EMOJI_KEYS_PER_DAY = 150;

export type StatEvent = { metric: StatMetric; key: string; count: number };
export type StatRow = { day: string; metric: StatMetric; key: string; count: number };

export type DayStats = {
  /** The day in India (IST), `YYYY-MM-DD`. */
  day: string;
  rooms: number;
  /** Device players who joined a room, host included. */
  joins: number;
  gamesStarted: number;
  /** Seats at the table when a game started, added up over the day. */
  playersInGames: number;
  gamesEnded: number;
  chatMessages: number;
  reactions: number;
};

export type EmojiStats = { emoji: string; reactions: number; inChat: number };

export type StatsReport = {
  /** Days newest first, every day in the window (empty days show zeros). */
  days: DayStats[];
  /** Every emoji seen in the window, most used first, plus every reaction emoji even at zero. */
  emoji: EmojiStats[];
  /** Reaction emoji nobody used in the window. */
  unusedReactions: string[];
  windowDays: number;
};

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** The calendar day in India for a time, as `YYYY-MM-DD`. */
export function istDay(timeMs: number): string {
  return new Date(timeMs + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** The `count` days ending at `today`, newest first. */
export function recentDays(today: string, count: number): string[] {
  const end = Date.parse(`${today}T00:00:00Z`);
  return Array.from({ length: count }, (_, index) => new Date(end - index * 86_400_000).toISOString().slice(0, 10));
}

const EMOJI_PATTERN = /\p{Extended_Pictographic}(?:\uFE0F|[\u{1F3FB}-\u{1F3FF}]|\u200D\p{Extended_Pictographic}\uFE0F?)*/gu;
const EMOJI_PER_MESSAGE = 10;

/** The emoji inside a piece of text (only the symbols, never the words around them). */
export function emojiIn(text: string): string[] {
  return (text.match(EMOJI_PATTERN) ?? []).slice(0, EMOJI_PER_MESSAGE);
}

/** Turns stored rows into the owner's report. A pure function so it is easy to test. */
export function buildReport(rows: readonly StatRow[], today: string, windowDays: number): StatsReport {
  const days = recentDays(today, windowDays);
  const wanted = new Set(days);
  const perDay = new Map<string, DayStats>(
    days.map((day) => [day, { day, rooms: 0, joins: 0, gamesStarted: 0, playersInGames: 0, gamesEnded: 0, chatMessages: 0, reactions: 0 }]),
  );
  const emoji = new Map<string, EmojiStats>(REACTION_EMOJI.map((symbol) => [symbol, { emoji: symbol, reactions: 0, inChat: 0 }]));
  const emojiEntry = (symbol: string): EmojiStats => {
    let entry = emoji.get(symbol);
    if (entry === undefined) {
      entry = { emoji: symbol, reactions: 0, inChat: 0 };
      emoji.set(symbol, entry);
    }
    return entry;
  };
  for (const row of rows) {
    if (!wanted.has(row.day)) continue;
    const day = perDay.get(row.day)!;
    switch (row.metric) {
      case STAT_METRIC.ROOMS:
        day.rooms += row.count;
        break;
      case STAT_METRIC.JOINS:
        day.joins += row.count;
        break;
      case STAT_METRIC.GAMES_STARTED:
        day.gamesStarted += row.count;
        break;
      case STAT_METRIC.PLAYERS_IN_GAMES:
        day.playersInGames += row.count;
        break;
      case STAT_METRIC.GAMES_ENDED:
        day.gamesEnded += row.count;
        break;
      case STAT_METRIC.CHAT_MESSAGES:
        day.chatMessages += row.count;
        break;
      case STAT_METRIC.REACTIONS:
        day.reactions += row.count;
        emojiEntry(row.key).reactions += row.count;
        break;
      case STAT_METRIC.CHAT_EMOJI:
        emojiEntry(row.key).inChat += row.count;
        break;
    }
  }
  const sorted = [...emoji.values()].sort((a, b) => b.reactions + b.inChat - (a.reactions + a.inChat));
  return {
    days: days.map((day) => perDay.get(day)!),
    emoji: sorted,
    unusedReactions: REACTION_EMOJI.filter((symbol) => emoji.get(symbol)!.reactions === 0),
    windowDays,
  };
}
