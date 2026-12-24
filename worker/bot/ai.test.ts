import { describe, expect, it, vi } from "vitest";
import { AI_BACKOFF_MS, AI_CALLS_PER_ROOM, ASK, BotAi, buildMessages, tidy, type AiRun } from "./ai";

const reply = (content: string) => ({ choices: [{ message: { content } }] });

describe("the bot's optional AI words", () => {
  it("uses the model's line when it is fit for the chat", async () => {
    expect(await new BotAi(async () => reply('"Arre wah, nice one 😄"')).line([])).toBe("Arre wah, nice one 😄");
  });

  it("gives nothing (so the written line is used) when there is no AI, it fails, or it is slow", async () => {
    expect(await new BotAi(null).line([])).toBeNull();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await new BotAi(async () => Promise.reject(new Error("out of allowance"))).line([])).toBeNull();
    warn.mockRestore();
    expect(await new BotAi(() => new Promise(() => {}), Date.now, 10).line([])).toBeNull();
  });

  it("stops asking for a while after a failure, and for good after the room's cap", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    let now = 0;
    const run = vi.fn<AiRun>().mockRejectedValueOnce(new Error("429")).mockResolvedValue(reply("hi"));
    const ai = new BotAi(run, () => now);
    await ai.line([]);
    expect(await ai.line([])).toBeNull();
    expect(run).toHaveBeenCalledTimes(1);
    now = AI_BACKOFF_MS;
    for (let i = 0; i < AI_CALLS_PER_ROOM + 5; i++) await ai.line([]);
    expect(run).toHaveBeenCalledTimes(AI_CALLS_PER_ROOM);
    warn.mockRestore();
  });

  it("refuses links, long text and empty answers", () => {
    for (const bad of ["see www.example.com", "x".repeat(200), "   ", ""]) expect(tidy(reply(bad)), bad).toBeNull();
    expect(tidy(null)).toBeNull();
  });

  it("hides players' nicknames in everything it sends", () => {
    const names = ["Aman", "Riya (R)"];
    const history = [{ id: "m1", from: "bot-id", text: "Aman, you are blushing!", at: 1 }, { id: "m2", from: "p1", text: "ask riya (r) not me", at: 2 }];
    const sent = JSON.stringify([
      buildMessages({ kind: ASK.REPLY }, history, new Set(["bot-id"]), names),
      buildMessages({ kind: ASK.ANSWER, question: "What do you like about Aman?" }, [], new Set(), names),
      buildMessages({ kind: ASK.REACT, question: "Who is funny?", answer: "AMAN" }, [], new Set(), names),
    ]);
    expect(sent.toLowerCase()).not.toContain("aman");
    expect(sent.toLowerCase()).not.toContain("riya");
    expect(sent).toContain("friend, you are blushing!");
  });

  it("also hides a first name on its own and look-alike letters", () => {
    const sent = JSON.stringify(buildMessages({ kind: ASK.ANSWER, question: "Is Aman or ＲＩＹＡ funnier?" }, [], new Set(), ["Aman Kumar", "Riya 2"]));
    expect(sent).toContain("Is friend or friend funnier?");
  });

  it("remembers the room's calls, so sleeping does not reset the cap", async () => {
    const spent: number[] = [];
    const run = vi.fn<AiRun>().mockResolvedValue(reply("hi"));
    const ai = new BotAi(run, Date.now, 1000, { used: AI_CALLS_PER_ROOM - 1, save: (used) => spent.push(used) });
    expect(await ai.line([])).toBe("hi");
    expect(await ai.line([])).toBeNull();
    expect(spent).toEqual([AI_CALLS_PER_ROOM]);
  });

  it("sends the chat without names or ids", () => {
    const history = [{ id: "m1", from: "player-secret-id", text: "hello", at: 1 }, { id: "m2", from: "bot-id", text: "hiii", at: 2 }];
    const messages = buildMessages({ kind: ASK.REPLY }, history, new Set(["bot-id"]));
    expect(messages.slice(1)).toEqual([{ role: "user", content: "hello" }, { role: "assistant", content: "hiii" }]);
    expect(JSON.stringify(messages)).not.toContain("player-secret-id");
  });
});
