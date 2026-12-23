import { ANSWER_MODE } from "@shared/game/answers";
import { CUSTOM_QUESTION_MAX, QUESTION_REFUSAL } from "@shared/game/custom-questions";
import { PROMPT_TYPE, PROMPT_TYPE_RULE, QUESTION_SOURCE, ROOM_STATUS } from "@shared/game/enums";
import { COMMAND_TYPE } from "@shared/protocol/commands";
import { ERROR_CODE, ERROR_DETAIL } from "@shared/protocol/errors";
import { describe, expect, it } from "vitest";
import { buildSnapshot } from "./snapshot";
import { TestGame } from "./testkit";
import type { EngineResult } from "./types";

const errorCode = (result: EngineResult) => (result.ok ? "OK" : result.error.code);
const reasonOf = (result: EngineResult) => (result.ok ? null : result.error.details?.[ERROR_DETAIL.REASON]);

const add = (game: TestGame, kind: (typeof PROMPT_TYPE)[keyof typeof PROMPT_TYPE], text: string, actor = game.hostId) => game.command(actor, COMMAND_TYPE.QUESTION_ADD, { kind, text });

/** A lobby with the host and two guests, "Our own questions" chosen. */
function customLobby(rule: (typeof PROMPT_TYPE_RULE)[keyof typeof PROMPT_TYPE_RULE] = PROMPT_TYPE_RULE.BOTH) {
  const game = new TestGame({ settings: { questionSource: QUESTION_SOURCE.CUSTOM, promptTypes: rule } });
  const [guest] = game.addPlayers(2) as [string, string];
  return { game, guest };
}

describe("the host's own questions", () => {
  it("lets the host add a question, tidying the spaces", () => {
    const { game } = customLobby();
    game.must(add(game, PROMPT_TYPE.TRUTH, "  What is   your best  secret? "));
    expect(game.state.customQuestions).toMatchObject([{ type: PROMPT_TYPE.TRUTH, text: "What is your best secret?" }]);
  });

  it("refuses anybody but the host", () => {
    const { game, guest } = customLobby();
    expect(errorCode(add(game, PROMPT_TYPE.DARE, "Sing a song for us all", guest))).toBe(ERROR_CODE.NOT_HOST);
    expect(game.state.customQuestions).toEqual([]);
  });

  it.each([
    ["too short", "Hi", QUESTION_REFUSAL.TOO_SHORT],
    ["too long", "x".repeat(161), QUESTION_REFUSAL.TOO_LONG],
    ["a link", "Visit https://example.com and tell us", QUESTION_REFUSAL.BLOCKED],
  ])("refuses a question that is %s and says why", (_name, text, reason) => {
    const { game } = customLobby();
    const result = add(game, PROMPT_TYPE.TRUTH, text);
    expect(errorCode(result)).toBe(ERROR_CODE.QUESTION_REFUSED);
    expect(reasonOf(result)).toBe(reason);
    expect(game.state.customQuestions).toEqual([]);
  });

  it("ignores the same question added twice", () => {
    const { game } = customLobby();
    game.must(add(game, PROMPT_TYPE.DARE, "Do ten jumping jacks"));
    const before = structuredClone(game.state.customQuestions);
    game.must(add(game, PROMPT_TYPE.DARE, "do ten JUMPING jacks"));
    expect(game.state.customQuestions).toEqual(before);
  });

  it("stops at the limit", () => {
    const { game } = customLobby();
    for (let i = 0; i < CUSTOM_QUESTION_MAX; i++) game.must(add(game, PROMPT_TYPE.TRUTH, `Question number ${i} for you`));
    const result = add(game, PROMPT_TYPE.TRUTH, "One question too many");
    expect(reasonOf(result)).toBe(QUESTION_REFUSAL.TOO_MANY);
  });

  it("removes a question, and only for the host", () => {
    const { game, guest } = customLobby();
    game.must(add(game, PROMPT_TYPE.TRUTH, "What scares you the most?"));
    const id = game.state.customQuestions[0]!.id;
    expect(errorCode(game.command(guest, COMMAND_TYPE.QUESTION_REMOVE, { questionId: id }))).toBe(ERROR_CODE.NOT_HOST);
    game.must(game.command(game.hostId, COMMAND_TYPE.QUESTION_REMOVE, { questionId: id }));
    expect(game.state.customQuestions).toEqual([]);
  });
});

describe("starting and playing with the host's own questions", () => {
  it("does not start without a truth and a dare, and names what is missing", () => {
    const { game } = customLobby();
    const empty = game.command(game.hostId, COMMAND_TYPE.GAME_START);
    expect(errorCode(empty)).toBe(ERROR_CODE.CUSTOM_QUESTIONS_MISSING);
    expect(reasonOf(empty)).toBe("truth,dare");
    game.must(add(game, PROMPT_TYPE.TRUTH, "What is your biggest fear?"));
    expect(reasonOf(game.command(game.hostId, COMMAND_TYPE.GAME_START))).toBe(PROMPT_TYPE.DARE);
    expect(game.state.status).toBe(ROOM_STATUS.LOBBY);
  });

  it("needs only the type the room allows", () => {
    const { game } = customLobby(PROMPT_TYPE_RULE.DARE);
    game.must(add(game, PROMPT_TYPE.DARE, "Dance like nobody is watching"));
    game.start();
    expect(game.state.status).toBe(ROOM_STATUS.PLAYING);
  });

  it("draws from the host's list, ignoring the decks, and a truth is answered in a box", () => {
    const { game } = customLobby();
    game.must(add(game, PROMPT_TYPE.TRUTH, "Who here would you trust with a secret?"));
    game.must(add(game, PROMPT_TYPE.DARE, "Say the alphabet backwards"));
    game.start();
    const target = game.spinAndReveal();
    game.must(game.command(target.id, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.TRUTH }));
    const prompt = game.state.turn!.prompt!;
    expect(prompt).toMatchObject({ type: PROMPT_TYPE.TRUTH, text: "Who here would you trust with a secret?", hinglish: "Who here would you trust with a secret?", answer: { mode: ANSWER_MODE.TEXT } });
    game.must(game.command(target.id, COMMAND_TYPE.TURN_DONE));
    const next = game.spinAndReveal();
    game.must(game.command(next.id, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.DARE }));
    expect(game.state.turn!.prompt).toMatchObject({ text: "Say the alphabet backwards", answer: null });
  });

  it("does not repeat a question until the list is used up, then starts over", () => {
    const { game } = customLobby(PROMPT_TYPE_RULE.TRUTH);
    game.must(add(game, PROMPT_TYPE.TRUTH, "First question for the group"));
    game.must(add(game, PROMPT_TYPE.TRUTH, "Second question for the group"));
    game.start();
    const seen: string[] = [];
    for (let i = 0; i < 3; i++) {
      const target = game.spinAndReveal();
      game.must(game.command(target.id, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.TRUTH }));
      seen.push(game.state.turn!.prompt!.text);
      game.must(game.command(target.id, COMMAND_TYPE.TURN_DONE));
    }
    expect(new Set(seen.slice(0, 2)).size).toBe(2);
    expect(seen).toHaveLength(3);
  });

  it("does not switch to the host's questions in the middle of a game while the list is empty", () => {
    const game = new TestGame();
    game.addPlayers(2);
    game.start();
    const result = game.command(game.hostId, COMMAND_TYPE.ROOM_UPDATE_SETTINGS, { patch: { questionSource: QUESTION_SOURCE.CUSTOM } });
    expect(errorCode(result)).toBe(ERROR_CODE.CUSTOM_QUESTIONS_MISSING);
    expect(game.state.settings.questionSource).toBe(QUESTION_SOURCE.READY_MADE);
  });

  it("switches in the middle of a turn once the list is ready, leaving the card on screen alone", () => {
    const game = new TestGame();
    game.addPlayers(2);
    game.start();
    const target = game.spinAndReveal();
    game.must(game.command(target.id, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.TRUTH }));
    const shown = game.state.turn!.prompt!.text;
    game.must(add(game, PROMPT_TYPE.TRUTH, "What did you dream about?"));
    game.must(add(game, PROMPT_TYPE.DARE, "Clap your hands five times"));
    game.must(game.command(game.hostId, COMMAND_TYPE.ROOM_UPDATE_SETTINGS, { patch: { questionSource: QUESTION_SOURCE.CUSTOM } }));
    expect(game.state.settings.questionSource).toBe(QUESTION_SOURCE.CUSTOM);
    expect(game.state.turn!.prompt!.text).toBe(shown);
  });

  it("keeps the list when the host plays again", () => {
    const { game } = customLobby(PROMPT_TYPE_RULE.DARE);
    game.must(add(game, PROMPT_TYPE.DARE, "Do your best robot walk"));
    game.start();
    game.must(game.command(game.hostId, COMMAND_TYPE.GAME_END));
    game.must(game.command(game.hostId, COMMAND_TYPE.GAME_PLAY_AGAIN));
    expect(game.state.customQuestions).toHaveLength(1);
  });
});

describe("who sees the host's questions", () => {
  it("gives everybody the counts and only the host the list", () => {
    const { game } = customLobby();
    game.must(add(game, PROMPT_TYPE.TRUTH, "What is your hidden talent?"));
    game.must(add(game, PROMPT_TYPE.DARE, "Make up a short rap about us"));
    const forEveryone = buildSnapshot(game.state, game.now);
    expect(forEveryone.customQuestions).toEqual({ truths: 1, dares: 1, list: null });
    expect(JSON.stringify(forEveryone)).not.toContain("hidden talent");
    const forHost = buildSnapshot(game.state, game.now, true);
    expect(forHost.customQuestions.list?.map((question) => question.text)).toEqual(["What is your hidden talent?", "Make up a short rap about us"]);
  });
});
