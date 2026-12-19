import { ANSWER_MODE, type AnswerSpec } from "@shared/game/answers";
import { PROMPT_TYPE, ROOM_MODE, TURN_OUTCOME, TURN_PHASE } from "@shared/game/enums";
import { COMMAND_TYPE } from "@shared/protocol/commands";
import { ERROR_CODE } from "@shared/protocol/errors";
import { describe, expect, it } from "vitest";
import { buildSnapshot } from "./snapshot";
import { fixturePrompts, TestGame, type TestGameOptions } from "./testkit";
import type { EngineResult } from "./types";

const errorCode = (result: EngineResult) => (result.ok ? "OK" : result.error.code);
const options = [
  { text: "Tea", hinglish: "Chai" },
  { text: "Coffee", hinglish: "Coffee hi" },
  { text: "Juice", hinglish: "Juice hi" },
];
const MULTI: AnswerSpec = { mode: ANSWER_MODE.MULTI, options, max: 2 };

/** A game whose every truth is answered the same way, with the target already looking at a prompt. */
function atPrompt(spec?: AnswerSpec, promptType: typeof PROMPT_TYPE.TRUTH | typeof PROMPT_TYPE.DARE = PROMPT_TYPE.TRUTH, setup: TestGameOptions = {}) {
  const prompts = fixturePrompts().map((prompt) => (spec && prompt.answer ? { ...prompt, answer: spec } : prompt));
  const game = new TestGame({ prompts, ...setup });
  game.addPlayers(2);
  game.start();
  const target = game.spinAndReveal();
  game.must(game.command(target.id, COMMAND_TYPE.TURN_CHOOSE, { promptType }));
  const bystander = game.state.players.find((player) => player.id !== target.id && player.id !== game.hostId)!;
  return { game, target, bystander };
}

const answer = (game: TestGame, actorId: string, input: Record<string, unknown>) => game.command(actorId, COMMAND_TYPE.TURN_ANSWER, input);

describe("turn.answer", () => {
  it("ends the turn as done and shows the typed words to the room", () => {
    const { game, target } = atPrompt();
    const question = game.state.turn!.prompt!;
    game.must(answer(game, target.id, { text: "  My   dog. " }));
    const result = buildSnapshot(game.state, game.now).lastResult!;
    expect(result.outcome).toBe(TURN_OUTCOME.DONE);
    expect(result.answer).toEqual({ question: { text: question.text, hinglish: question.hinglish }, picked: [], text: "My dog." });
    expect(game.player(target.id).stats.done).toBe(1);
    expect(game.state.turn!.phase).toBe(TURN_PHASE.AWAITING_SPIN);
  });

  it("shows the picked options in both wordings", () => {
    const { game, target } = atPrompt(MULTI);
    game.must(answer(game, target.id, { choices: [2, 0] }));
    expect(game.state.lastResult!.answer).toMatchObject({ picked: [options[0], options[2]], text: "" });
  });

  it("sends the options with the current prompt", () => {
    const { game } = atPrompt(MULTI);
    expect(buildSnapshot(game.state, game.now).turn!.prompt!.answer).toEqual(MULTI);
  });

  it("is only for the picked player, not the host or anyone watching", () => {
    const { game, target, bystander } = atPrompt();
    expect(errorCode(answer(game, bystander.id, { text: "hello" }))).toBe(ERROR_CODE.NOT_ALLOWED);
    if (target.id !== game.hostId) expect(errorCode(answer(game, game.hostId, { text: "hello" }))).toBe(ERROR_CODE.NOT_ALLOWED);
  });

  it("refuses a dare", () => {
    const { game, target } = atPrompt(undefined, PROMPT_TYPE.DARE);
    expect(errorCode(answer(game, target.id, { text: "done" }))).toBe(ERROR_CODE.NOT_ALLOWED);
  });

  it("refuses the wrong shape, links and blocked words, and leaves the prompt up", () => {
    const { game, target } = atPrompt();
    for (const input of [{ choices: [0] }, { text: "   " }, { text: "see www.example.com" }, { text: "my password is here" }]) {
      expect(errorCode(answer(game, target.id, input))).toBe(ERROR_CODE.ANSWER_REFUSED);
    }
    expect(game.state.turn!.phase).toBe(TURN_PHASE.PROMPT);
    const picks = atPrompt(MULTI);
    expect(errorCode(answer(picks.game, picks.target.id, { choices: [0, 1, 2] }))).toBe(ERROR_CODE.ANSWER_REFUSED);
  });

  it("cannot be sent twice or changed", () => {
    const { game, target } = atPrompt();
    const turnId = game.state.turn!.id;
    game.must(answer(game, target.id, { text: "first" }));
    expect(errorCode(answer(game, target.id, { turnId, text: "second" }))).toBe(ERROR_CODE.STALE_TURN);
    expect(game.state.lastResult!.answer!.text).toBe("first");
  });

  it("still lets the player say it aloud, with nothing to show", () => {
    const { game, target } = atPrompt(MULTI);
    game.must(game.command(target.id, COMMAND_TYPE.TURN_DONE));
    expect(game.state.lastResult!.answer).toBeNull();
  });

  it("lets the shared screen's device answer for a seat it controls", () => {
    const game = new TestGame({ mode: ROOM_MODE.LOCAL });
    game.must(game.command(game.hostId, COMMAND_TYPE.SEAT_ADD, { nickname: "Aman" }));
    game.start();
    const target = game.spinAndReveal();
    game.must(game.command(game.hostId, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.TRUTH }));
    game.must(answer(game, game.hostId, { text: "spoken and typed" }));
    expect(game.state.lastResult!.targetId).toBe(target.id);
  });
});
