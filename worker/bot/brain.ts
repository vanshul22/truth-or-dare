import type { ReactionEmoji } from "@shared/game/chat";
import { PLAYER_KIND, PROMPT_TYPE, PROMPT_TYPE_RULE, ROOM_STATUS, TURN_OUTCOME, TURN_PHASE, WHO_CAN_SPIN } from "@shared/game/enums";
import { pickOne, randomInt, type Rng } from "@shared/game/rng";
import { COMMAND_TYPE, type Command } from "@shared/protocol/commands";
import type { Player, RoomState } from "../engine/types";
import { ASK, type AiAsk } from "./ai";
import { BOT_ANSWERS, LINES, MOOD, REACTIONS_FOR, type Mood } from "./lines";

/*
 * How the computer player decides. Both functions only look at the room, so they are tested without a clock or
 * a socket; the Durable Object adds the waiting. The bot sends ordinary commands, so the engine holds it to the
 * same rules as everyone else.
 */

type WithoutId<T> = T extends unknown ? Omit<T, "cmdId"> : never;
export type BotMove = {
  botId: string;
  /** Changes whenever the situation does, so a move already waiting is not planned twice. */
  key: string;
  delayMs: number;
  command: WithoutId<Command>;
  /** A question the AI may answer in place of the written words. */
  ai?: AiAsk;
};
/** `ai`: the AI may replace `text`, which stays as the fallback. */
export type BotSay = { botId: string; delayMs: number; text?: string; emoji?: ReactionEmoji; ai?: AiAsk };

const DELAY = {
  SPIN: [1500, 2800],
  CHOOSE: [1800, 3200],
  PLAY: [4500, 7500],
  SAY: [900, 2200],
} as const;

/** How often the bot speaks up about things that happen often; big moments always get a word. */
const CHATTY = 0.7;
const SOMETIMES_REACT = 0.6;

const between = (rng: Rng, [from, to]: readonly [number, number]) => from + randomInt(rng, to - from);
const bots = (state: RoomState): Player[] => state.players.filter((player) => player.kind === PLAYER_KIND.BOT);
/** The bot never plays to an empty room. */
const someoneWatching = (state: RoomState): boolean => state.players.some((player) => player.kind === PLAYER_KIND.DEVICE && player.online);

export function planMove(state: RoomState, rng: Rng): BotMove | null {
  const turn = state.turn;
  if (state.status !== ROOM_STATUS.PLAYING || turn === null || !someoneWatching(state)) return null;
  const isBot = (id: string | null) => bots(state).some((bot) => bot.id === id);
  const move = (botId: string, delay: readonly [number, number], command: BotMove["command"]): BotMove => ({
    botId,
    key: `${turn.id}:${turn.phase}:${turn.prompt?.id ?? ""}:${botId}`,
    delayMs: between(rng, delay),
    command,
  });

  if (turn.phase === TURN_PHASE.AWAITING_SPIN) {
    if (turn.spinnerId === null || !isBot(turn.spinnerId) || state.settings.whoCanSpin === WHO_CAN_SPIN.HOST) return null;
    return move(turn.spinnerId, DELAY.SPIN, { type: COMMAND_TYPE.TURN_SPIN, turnId: turn.id });
  }
  const botId = turn.targetId;
  if (botId === null || !isBot(botId)) return null;

  if (turn.phase === TURN_PHASE.CHOOSING) {
    const allowed = state.settings.promptTypes;
    const promptType = allowed === PROMPT_TYPE_RULE.BOTH ? pickOne(rng, [PROMPT_TYPE.TRUTH, PROMPT_TYPE.DARE]) : allowed;
    return move(botId, DELAY.CHOOSE, { type: COMMAND_TYPE.TURN_CHOOSE, turnId: turn.id, promptType });
  }
  if (turn.phase !== TURN_PHASE.PROMPT || turn.timedOut || turn.prompt === null) return null;
  const spec = turn.prompt.answer ?? null;
  if (spec === null) return move(botId, DELAY.PLAY, { type: COMMAND_TYPE.TURN_DONE, turnId: turn.id });
  const answer = "options" in spec ? { choices: [randomInt(rng, spec.options.length)] } : { text: pickOne(rng, BOT_ANSWERS) };
  const planned = move(botId, DELAY.PLAY, { type: COMMAND_TYPE.TURN_ANSWER, turnId: turn.id, ...answer });
  return "text" in answer ? { ...planned, ai: { kind: ASK.ANSWER, question: turn.prompt.text } } : planned;
}

function say(rng: Rng, bot: Player, mood: Mood, name: string, wordsChance = 1): BotSay {
  const emojis = REACTIONS_FOR[mood];
  return {
    botId: bot.id,
    delayMs: between(rng, DELAY.SAY),
    ...(rng() < wordsChance ? { text: pickOne(rng, LINES[mood]).replaceAll("{name}", name) } : {}),
    ...(emojis !== undefined && rng() < SOMETIMES_REACT ? { emoji: pickOne(rng, emojis) } : {}),
  };
}

/** What the bot has to say about one change to the room, if anything. */
export function banter(before: RoomState, after: RoomState, rng: Rng): BotSay | null {
  const all = bots(after);
  if (all.length === 0 || !someoneWatching(after)) return null;
  const bot = pickOne(rng, all);
  const human = after.players.find((player) => player.kind === PLAYER_KIND.DEVICE && player.online);
  const nameOf = (id: string | null) => after.players.find((player) => player.id === id)?.nickname ?? human?.nickname ?? "";

  if (before.status === ROOM_STATUS.LOBBY && after.status === ROOM_STATUS.PLAYING) return say(rng, bot, MOOD.GREET, human?.nickname ?? "");
  if (before.status !== ROOM_STATUS.ENDED && after.status === ROOM_STATUS.ENDED) return say(rng, bot, MOOD.GAME_OVER, human?.nickname ?? "");

  const result = after.lastResult;
  if (result !== null && result.turnId !== before.lastResult?.turnId) {
    const mine = all.find((candidate) => candidate.id === result.targetId);
    if (result.outcome === TURN_OUTCOME.PASSED) return say(rng, bot, MOOD.TEASE_PASS, result.targetNickname);
    if (result.outcome !== TURN_OUTCOME.DONE) return null;
    if (mine) return say(rng, mine, MOOD.MY_DONE, "", CHATTY);
    const praise = say(rng, bot, MOOD.PRAISE, result.targetNickname);
    const answer = result.answer;
    // Something they actually typed or picked is worth a reply about it.
    return answer ? { ...praise, ai: { kind: ASK.REACT, question: answer.question.text, answer: answer.text || answer.picked.map((option) => option.text).join(", ") } } : praise;
  }

  const turn = after.turn;
  if (turn === null || turn.targetId === null) return null;
  const mine = all.find((candidate) => candidate.id === turn.targetId);
  const card = turn.prompt?.id ?? null;
  const oldCard = before.turn?.id === turn.id ? (before.turn.prompt?.id ?? null) : null;
  if (card !== null && card !== oldCard) {
    if (turn.askedBy !== null) return say(rng, mine ?? bot, MOOD.ASKED, turn.askedBy, CHATTY);
    if (mine) return null;
    if (oldCard !== null) return say(rng, bot, MOOD.TEASE_SKIP, nameOf(turn.targetId), CHATTY);
    return say(rng, bot, turn.promptType === PROMPT_TYPE.TRUTH ? MOOD.TRUTH : MOOD.DARE, nameOf(turn.targetId), CHATTY);
  }
  if (before.turn?.phase !== TURN_PHASE.CHOOSING && turn.phase === TURN_PHASE.CHOOSING) {
    return mine ? say(rng, mine, MOOD.MY_TURN, "", CHATTY) : say(rng, bot, MOOD.YOUR_TURN, nameOf(turn.targetId), CHATTY);
  }
  return null;
}

const ASKS_IF_BOT = /\b(bot|robot|human|real|insaan|computer|ai)\b/i;
const GREETING = /^\s*(hi+|hey+|hello+|yo|hlo|namaste)\b/i;
const LAUGHING = /(haha|hehe|lol|lmao|😂|🤣)/i;

/** The bot's answer to something a person typed in chat. */
export function replyTo(state: RoomState, from: string, text: string, rng: Rng): BotSay | null {
  const all = bots(state);
  const sender = state.players.find((player) => player.id === from);
  if (all.length === 0 || sender === undefined || sender.kind === PLAYER_KIND.BOT) return null;
  const named = all.find((bot) => text.toLowerCase().includes(bot.nickname.split(" ")[0]!.toLowerCase()));
  const bot = named ?? pickOne(rng, all);
  // Anyone who asks whether this is a real person is always told the truth.
  if (ASKS_IF_BOT.test(text) && text.includes("?")) return say(rng, bot, MOOD.IDENTITY, sender.nickname);
  const mood = GREETING.test(text) ? MOOD.HELLO : LAUGHING.test(text) ? MOOD.LAUGH : text.includes("?") ? MOOD.QUESTION : MOOD.CHATTER;
  // In a group the bot joins in now and then; alone with one person it always answers.
  const people = state.players.filter((player) => player.kind === PLAYER_KIND.DEVICE).length;
  if (!named && people > 1 && rng() >= 0.3) return null;
  return { ...say(rng, bot, mood, sender.nickname), ai: { kind: ASK.REPLY } };
}
