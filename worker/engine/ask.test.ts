import { PROMPT_TYPE, ROOM_MODE, TURN_PHASE } from "@shared/game/enums";
import { COMMAND_TYPE } from "@shared/protocol/commands";
import { ERROR_CODE } from "@shared/protocol/errors";
import { describe, expect, it } from "vitest";
import { buildSnapshot } from "./snapshot";
import { TestGame } from "./testkit";
import type { EngineResult } from "./types";

const errorCode = (result: EngineResult) => (result.ok ? "OK" : result.error.code);

const QUESTION = "What is the last lie you told me?";

/** A truth on screen for someone who is not the host, in a room of three. */
function onCard(options: ConstructorParameters<typeof TestGame>[0] = {}) {
  const game = new TestGame(options);
  game.addPlayers(2);
  game.start();
  const target = game.spinAndReveal();
  game.must(game.command(target.id, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.TRUTH }));
  const others = game.state.players.filter((player) => player.id !== target.id).map((player) => player.id);
  const ask = (actor: string, text = QUESTION) => game.command(actor, COMMAND_TYPE.TURN_ASK, { turnId: game.state.turn!.id, text });
  return { game, target, others: others as [string, string], ask };
}

describe("a player's own question for the picked player", () => {
  it("replaces the card, keeps truth or dare, and says who asked", () => {
    const { game, others, ask } = onCard();
    game.must(ask(others[0]));
    expect(game.state.turn).toMatchObject({ phase: TURN_PHASE.PROMPT, promptType: PROMPT_TYPE.TRUTH, prompt: { text: QUESTION } });
    const asker = game.state.players.find((player) => player.id === others[0])!;
    expect(buildSnapshot(game.state, game.now).turn?.askedBy).toBe(asker.nickname);
  });

  it("is taken once a turn: nobody can change it, and it cannot be skipped", () => {
    const { game, target, others, ask } = onCard();
    game.must(ask(others[0]));
    expect(errorCode(ask(others[1], "What did you eat today?"))).toBe(ERROR_CODE.ALREADY_ASKED);
    expect(errorCode(ask(others[0], "What did you eat today?"))).toBe(ERROR_CODE.ALREADY_ASKED);
    expect(errorCode(game.command(target.id, COMMAND_TYPE.TURN_SKIP, { turnId: game.state.turn!.id }))).toBe(ERROR_CODE.NOT_ALLOWED);
    expect(game.state.turn!.prompt!.text).toBe(QUESTION);
    game.must(game.command(target.id, COMMAND_TYPE.TURN_PASS, { turnId: game.state.turn!.id }));
  });

  it("is not for the picked player themselves", () => {
    const { target, ask } = onCard();
    expect(errorCode(ask(target.id))).toBe(ERROR_CODE.NOT_ALLOWED);
  });

  it("is refused when the host turns it off", () => {
    const { others, ask } = onCard({ settings: { playerQuestions: false } });
    expect(errorCode(ask(others[0]))).toBe(ERROR_CODE.NOT_ALLOWED);
  });

  it("is held to the same words as other typed questions", () => {
    const { game, others, ask } = onCard();
    const before = game.state.turn!.prompt!.text;
    expect(errorCode(ask(others[0], "Open https://example.com and read it"))).toBe(ERROR_CODE.QUESTION_REFUSED);
    expect(errorCode(ask(others[0], "Hi"))).toBe(ERROR_CODE.QUESTION_REFUSED);
    expect(game.state.turn!.prompt!.text).toBe(before);
  });

  it("can be typed on a shared screen", () => {
    const game = new TestGame({ mode: ROOM_MODE.LOCAL });
    game.must(game.command(game.hostId, COMMAND_TYPE.SEAT_ADD, { nickname: "Bela" }));
    game.start();
    const target = game.spinAndReveal();
    game.must(game.command(game.hostId, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.DARE }));
    game.must(game.command(game.hostId, COMMAND_TYPE.TURN_ASK, { turnId: game.state.turn!.id, text: "Sing for ten seconds" }));
    expect(game.state.turn).toMatchObject({ targetId: target.id, prompt: { text: "Sing for ten seconds" } });
  });
});
