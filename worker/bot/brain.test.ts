import { isBlockedPlayerText } from "@shared/content/chat-filter";
import { cleanChatText } from "@shared/game/chat";
import { BOT_NAMES } from "@shared/game/constants";
import { PLAYER_KIND, PROMPT_TYPE, ROOM_MODE, ROOM_STATUS, TURN_PHASE } from "@shared/game/enums";
import { seededRng } from "@shared/game/rng";
import { COMMAND_TYPE } from "@shared/protocol/commands";
import { ERROR_CODE } from "@shared/protocol/errors";
import { describe, expect, it } from "vitest";
import { INPUT_TYPE } from "../engine/enums";
import { TestGame } from "../engine/testkit";
import type { EngineResult, RoomState } from "../engine/types";
import { banter, planMove, replyTo } from "./brain";
import { BOT_ANSWERS, LINES, MOOD } from "./lines";

const errorCode = (result: EngineResult) => (result.ok ? "OK" : result.error.code);
const botOf = (state: RoomState) => state.players.find((player) => player.kind === PLAYER_KIND.BOT)!;

function withBot(options: ConstructorParameters<typeof TestGame>[0] = {}) {
  const game = new TestGame(options);
  game.must(game.command(game.hostId, COMMAND_TYPE.BOT_ADD));
  return game;
}

describe("seating a bot", () => {
  it("lets the host add up to two, both clearly named", () => {
    const game = withBot();
    game.must(game.command(game.hostId, COMMAND_TYPE.BOT_ADD));
    expect(game.state.players.filter((player) => player.kind === PLAYER_KIND.BOT).map((player) => player.nickname)).toEqual([...BOT_NAMES]);
    for (const name of BOT_NAMES) expect(name).toMatch(/\bBot$/);
    expect(errorCode(game.command(game.hostId, COMMAND_TYPE.BOT_ADD))).toBe(ERROR_CODE.NOT_ALLOWED);
  });

  it("is for the host only, and not for shared screens or open rooms", () => {
    const game = new TestGame();
    const [guest] = game.addPlayers(1);
    expect(errorCode(game.command(guest!, COMMAND_TYPE.BOT_ADD))).toBe(ERROR_CODE.NOT_HOST);
    for (const options of [{ mode: ROOM_MODE.LOCAL }, { isPublic: true }]) {
      const other = new TestGame(options);
      expect(errorCode(other.command(other.hostId, COMMAND_TYPE.BOT_ADD))).toBe(ERROR_CODE.NOT_ALLOWED);
    }
  });

  it("never makes a bot the host", () => {
    const game = withBot();
    game.presence(game.hostId, false);
    game.advanceAndTick(10 * 60_000);
    expect(game.state.hostId).not.toBe(botOf(game.state).id);
  });

  it("lets a bot take turns only, never manage the room", () => {
    const game = withBot();
    const bot = botOf(game.state).id;
    for (const type of [COMMAND_TYPE.SEAT_ADD, COMMAND_TYPE.GAME_START, COMMAND_TYPE.BOT_ADD]) {
      expect(errorCode(game.command(bot, type, type === COMMAND_TYPE.SEAT_ADD ? { nickname: "Ghost" } : {})), type).toBe(ERROR_CODE.NOT_ALLOWED);
    }
  });

  it("can be removed like anyone else", () => {
    const game = withBot();
    game.must(game.command(game.hostId, COMMAND_TYPE.PLAYER_KICK, { playerId: botOf(game.state).id }));
    expect(game.state.players).toHaveLength(1);
  });
});

/** Plays a whole game in which the person answers at once and the bot moves as planned. */
function playOut(seed: number) {
  const game = withBot({ seed, settings: { totalTurns: 20 } });
  const rng = seededRng(seed + 100);
  const said: string[] = [];
  let botTurns = 0;
  const step = (act: () => void) => {
    const before = game.state;
    act();
    const words = banter(before, game.state, rng);
    if (words?.text !== undefined) said.push(words.text);
  };
  step(() => game.start());
  for (let moves = 0; moves < 500 && game.state.status === ROOM_STATUS.PLAYING; moves++) {
    const move = planMove(game.state, rng);
    const turn = game.state.turn!;
    if (move !== null) {
      if (move.command.type === COMMAND_TYPE.TURN_DONE || move.command.type === COMMAND_TYPE.TURN_ANSWER) botTurns += 1;
      step(() => game.must(game.run({ type: INPUT_TYPE.COMMAND, actorId: move.botId, command: { ...move.command, cmdId: `bot-${seed}-${moves}` } })));
    } else if (turn.spin !== null && game.state.turn!.phase === TURN_PHASE.SPINNING) {
      step(() => game.advanceAndTick(turn.spin!.revealAt - game.now));
    } else if (turn.phase === TURN_PHASE.AWAITING_SPIN) {
      step(() => game.must(game.command(game.hostId, COMMAND_TYPE.TURN_SPIN)));
    } else if (turn.phase === TURN_PHASE.CHOOSING) {
      step(() => game.must(game.command(game.hostId, COMMAND_TYPE.TURN_CHOOSE, { promptType: seed % 2 === 0 ? PROMPT_TYPE.TRUTH : PROMPT_TYPE.DARE })));
    } else {
      step(() => game.must(game.command(game.hostId, COMMAND_TYPE.TURN_DONE)));
    }
  }
  return { game, said, botTurns };
}

describe("playing against a bot", () => {
  it.each([1, 2, 3, 4, 5, 6])("finishes a whole game, with the bot taking turns and talking (seed %i)", (seed) => {
    const { game, said, botTurns } = playOut(seed);
    expect(game.state.status).toBe(ROOM_STATUS.ENDED);
    expect(botTurns).toBeGreaterThan(0);
    expect(said.length).toBeGreaterThan(8);
    expect(said.join(" ")).not.toContain("{name}");
  });

  it("stops playing when no person is connected", () => {
    const game = withBot();
    game.start();
    const rng = seededRng(1);
    game.state.turn!.spinnerId = botOf(game.state).id;
    expect(planMove(game.state, rng)).not.toBeNull();
    game.presence(game.hostId, false);
    expect(planMove(game.state, rng)).toBeNull();
  });
});

describe("chatting with a bot", () => {
  const rng = () => seededRng(3);

  it("always admits to being a bot when asked", () => {
    const game = withBot();
    for (const question of ["are you a bot?", "tum real insaan ho?", "is this a human?"]) {
      const reply = replyTo(game.state, game.hostId, question, rng());
      expect(LINES[MOOD.IDENTITY].map((line) => line.replaceAll("{name}", "Host"))).toContain(reply?.text);
    }
  });

  it("answers a person who is alone with it, and never itself", () => {
    const game = withBot();
    expect(replyTo(game.state, game.hostId, "hello", rng())?.text).toBeTruthy();
    expect(replyTo(game.state, botOf(game.state).id, "hello", rng())).toBeNull();
  });

  it("only says things the chat rules allow", () => {
    for (const line of [...Object.values(LINES).flat(), ...BOT_ANSWERS]) {
      const cleaned = cleanChatText(line.replaceAll("{name}", "Riya"));
      expect(cleaned.ok && !isBlockedPlayerText(cleaned.text), line).toBe(true);
    }
  });
});
