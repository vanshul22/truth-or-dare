import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { CHAT_EMOJI_KEYS_PER_DAY, istDay, STAT_METRIC, STATS_RETENTION_DAYS, type StatsReport } from "@shared/protocol/stats";
import { COMMAND_TYPE } from "@shared/protocol/command-types";
import { CLIENT_MESSAGE, SERVER_MESSAGE } from "@shared/protocol/messages";
import { ROUTE } from "@shared/protocol/routes";
import { HEADER, HEADER_VALUE, HTTP_STATUS } from "../http";
import { call, createRoomOverHttp, ORIGIN, TestClient } from "../room/testClient";
import { handleAdminStats } from "./admin";
import { STATS_OBJECT_NAME } from "./StatsDO";

const FIRE = "🔥";
const FIRST_KEY = "e0";
const TOKEN = "test-owner-token-0123456789-abcdefghij";
const NOW = Date.parse("2026-12-22T10:00:00Z");
let counter = 0;
const isolated = () => env.STATS.get(env.STATS.idFromName(`stats-test-${++counter}`));
const globalStats = () => env.STATS.get(env.STATS.idFromName(STATS_OBJECT_NAME));

describe("StatsDO", () => {
  it("adds counts up for the day and reports them", async () => {
    const stats = isolated();
    await stats.record([{ metric: STAT_METRIC.ROOMS, key: "remote", count: 1 }, { metric: STAT_METRIC.JOINS, key: "", count: 3 }], NOW);
    await stats.record([{ metric: STAT_METRIC.JOINS, key: "", count: 2 }, { metric: STAT_METRIC.REACTIONS, key: "🔥", count: 1 }], NOW);
    const report = await stats.report(2, NOW);
    expect(report.days[0]).toMatchObject({ day: istDay(NOW), rooms: 1, joins: 5, reactions: 1 });
    expect(report.emoji.find((entry) => entry.emoji === FIRE)?.reactions).toBe(1);
  });

  it("ignores empty and negative counts", async () => {
    const stats = isolated();
    await stats.record([{ metric: STAT_METRIC.JOINS, key: "", count: 0 }, { metric: STAT_METRIC.JOINS, key: "", count: -4 }], NOW);
    expect((await stats.report(1, NOW)).days[0]!.joins).toBe(0);
  });

  it("stops adding new chat emoji for the day after the limit, but keeps counting known ones", async () => {
    const stats = isolated();
    const many = Array.from({ length: CHAT_EMOJI_KEYS_PER_DAY + 20 }, (_, index) => ({ metric: STAT_METRIC.CHAT_EMOJI, key: `e${index}`, count: 1 }));
    await stats.record(many, NOW);
    await stats.record([{ metric: STAT_METRIC.CHAT_EMOJI, key: FIRST_KEY, count: 4 }], NOW);
    const report = await stats.report(1, NOW);
    expect(report.emoji.filter((entry) => entry.inChat > 0)).toHaveLength(CHAT_EMOJI_KEYS_PER_DAY);
    expect(report.emoji.find((entry) => entry.emoji === FIRST_KEY)?.inChat).toBe(5);
  });

  it("forgets days older than the retention period", async () => {
    const stats = isolated();
    const old = NOW - (STATS_RETENTION_DAYS + 5) * 86_400_000;
    await stats.record([{ metric: STAT_METRIC.ROOMS, key: "remote", count: 1 }], old);
    await stats.record([{ metric: STAT_METRIC.ROOMS, key: "remote", count: 1 }], NOW);
    const report = await stats.report(STATS_RETENTION_DAYS + 10, NOW);
    expect(report.days.find((day) => day.day === istDay(old))?.rooms).toBe(0);
    expect(report.days.find((day) => day.day === istDay(NOW))?.rooms).toBe(1);
  });
});

describe(`GET ${ROUTE.ADMIN_STATS}`, () => {
  const ask = (headers: Record<string, string> = {}) => call(`${ROUTE.ADMIN_STATS}?days=3`, { headers: { [HEADER.ORIGIN]: ORIGIN, ...headers } });

  it("refuses a missing or wrong token", async () => {
    expect((await ask()).status).toBe(HTTP_STATUS.FORBIDDEN);
    expect((await ask({ [HEADER.AUTHORIZATION]: `${HEADER_VALUE.BEARER_PREFIX}wrong` })).status).toBe(HTTP_STATUS.FORBIDDEN);
  });

  it("returns the report for the right token, never cached", async () => {
    const response = await ask({ [HEADER.AUTHORIZATION]: `${HEADER_VALUE.BEARER_PREFIX}${TOKEN}` });
    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(response.headers.get(HEADER.CACHE_CONTROL)).toBe(HEADER_VALUE.NO_STORE);
    const report = (await response.json()) as StatsReport;
    expect(report.days).toHaveLength(3);
  });

  it("does not exist when no strong secret is set", async () => {
    const url = new URL(`https://worker.test${ROUTE.ADMIN_STATS}`);
    const request = new Request(url, { headers: { [HEADER.AUTHORIZATION]: `${HEADER_VALUE.BEARER_PREFIX}short` } });
    expect((await handleAdminStats(request, { ...env, ADMIN_TOKEN: undefined } as Env, url, {})).status).toBe(HTTP_STATUS.NOT_FOUND);
    expect((await handleAdminStats(request, { ...env, ADMIN_TOKEN: "short" } as Env, url, {})).status).toBe(HTTP_STATUS.NOT_FOUND);
  });

  it("is refused from a website we do not know", async () => {
    const response = await call(ROUTE.ADMIN_STATS, { headers: { [HEADER.ORIGIN]: "https://evil.example", [HEADER.AUTHORIZATION]: `${HEADER_VALUE.BEARER_PREFIX}${TOKEN}` } });
    expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
  });
});

/** A room that really runs, feeding the real stats object. */
describe("what a room reports", () => {
  const today = () => globalStats().report(1).then((report) => report.days[0]!);
  async function until<T>(read: () => Promise<T>, done: (value: T) => boolean): Promise<T> {
    for (let attempt = 0; attempt < 40; attempt++) {
      const value = await read();
      if (done(value)) return value;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return read();
  }

  it("counts a room, its players, a game, chat and reactions, and never the words", async () => {
    const before = await today();
    const beforeEmoji = (await globalStats().report(1)).emoji;
    const room = await createRoomOverHttp({ nickname: "Host" });
    const host = await TestClient.resume(room.code, room.playerId, room.token);
    await host.waitFor(SERVER_MESSAGE.WELCOME);
    await TestClient.join(room.code, "Guest", 2);
    host.send({ type: CLIENT_MESSAGE.CHAT, ref: "ref-0001", text: "party time 🎉🎉 secret words here" });
    host.send({ type: CLIENT_MESSAGE.REACTION, emoji: FIRE });
    host.send({ type: COMMAND_TYPE.GAME_START, cmdId: "cmd-start-0001" });

    const after = await until(today, (day) => day.gamesStarted > before.gamesStarted && day.chatMessages > before.chatMessages && day.reactions > before.reactions);
    expect(after.rooms - before.rooms).toBe(1);
    expect(after.joins - before.joins).toBe(2);
    expect(after.gamesStarted - before.gamesStarted).toBe(1);
    expect(after.playersInGames - before.playersInGames).toBe(2);
    expect(after.chatMessages - before.chatMessages).toBe(1);
    expect(after.reactions - before.reactions).toBe(1);

    const emoji = (await globalStats().report(1)).emoji;
    const gained = (symbol: string, kind: "inChat" | "reactions") => (emoji.find((entry) => entry.emoji === symbol)?.[kind] ?? 0) - (beforeEmoji.find((entry) => entry.emoji === symbol)?.[kind] ?? 0);
    expect(gained("🎉", "inChat")).toBe(2);
    expect(gained(FIRE, "reactions")).toBe(1);
    expect(JSON.stringify(emoji)).not.toContain("secret words");
  });
});
