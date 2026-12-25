import { QUESTION_HOLD_MS } from "@shared/game/constants";
import { PROMPT_TYPE, ROOM_MODE, TURN_PHASE } from "@shared/game/enums";
import { COMMAND_TYPE } from "@shared/protocol/commands";
import { ERROR_CODE } from "@shared/protocol/errors";
import { describe, expect, it } from "vitest";
import { INPUT_TYPE } from "./enums";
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

describe("the card is held while someone types a question", () => {
  const hold = (game: TestGame, playerId: string, on = true) => game.run({ type: INPUT_TYPE.HOLD, playerId, on });
  const act = (game: TestGame, actor: string, type: typeof COMMAND_TYPE.TURN_DONE | typeof COMMAND_TYPE.TURN_PASS | typeof COMMAND_TYPE.TURN_SKIP) =>
    errorCode(game.command(actor, type, { turnId: game.state.turn!.id }));

  it("stops the picked player and the host finishing it, then lets go by itself", () => {
    const { game, target, others } = onCard();
    game.must(hold(game, others[0]));
    expect(buildSnapshot(game.state, game.now).turn?.holdEndsAt).toBe(game.now + QUESTION_HOLD_MS);
    for (const type of [COMMAND_TYPE.TURN_DONE, COMMAND_TYPE.TURN_PASS, COMMAND_TYPE.TURN_SKIP] as const) expect(act(game, target.id, type)).toBe(ERROR_CODE.CARD_ON_HOLD);
    expect(act(game, game.hostId, COMMAND_TYPE.TURN_DONE)).toBe(ERROR_CODE.CARD_ON_HOLD);
    game.advance(QUESTION_HOLD_MS);
    expect(act(game, target.id, COMMAND_TYPE.TURN_DONE)).toBe("OK");
  });

  it("lets go when the box is closed or the question is sent, and holds only once a turn", () => {
    const closed = onCard();
    closed.game.must(hold(closed.game, closed.others[0]));
    closed.game.must(hold(closed.game, closed.others[0], false));
    closed.game.must(hold(closed.game, closed.others[1]));
    expect(closed.game.state.turn!.holdEndsAt).toBeNull();
    expect(act(closed.game, closed.target.id, COMMAND_TYPE.TURN_DONE)).toBe("OK");

    const sent = onCard();
    sent.game.must(hold(sent.game, sent.others[0]));
    sent.game.must(sent.ask(sent.others[0]));
    expect(act(sent.game, sent.target.id, COMMAND_TYPE.TURN_DONE)).toBe("OK");
  });

  it("is not for the picked player, and another person cannot let go of it", () => {
    const { game, target, others } = onCard();
    game.must(hold(game, target.id));
    expect(game.state.turn!.holdEndsAt ?? null).toBeNull();
    game.must(hold(game, others[0]));
    game.must(hold(game, others[1], false));
    expect(act(game, target.id, COMMAND_TYPE.TURN_DONE)).toBe(ERROR_CODE.CARD_ON_HOLD);
  });

  it("stops the prompt timer while it lasts", () => {
    const { game, others } = onCard({ settings: { turnTimerSec: 30 } });
    const ends = game.state.turn!.promptEndsAt!;
    game.must(hold(game, others[0]));
    game.advance(10_000);
    game.must(hold(game, others[0], false));
    expect(game.state.turn!.promptEndsAt).toBe(ends + 10_000);
  });
});
