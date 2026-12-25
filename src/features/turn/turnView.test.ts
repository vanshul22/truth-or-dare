import { describe, expect, it } from "vitest";
import { ANSWER_MODE } from "../../../shared/game/answers";
import { PLAYER_KIND, PROMPT_LANGUAGE, PROMPT_TYPE, PROMPT_TYPE_RULE, ROOM_MODE, ROOM_STATUS, TURN_OUTCOME, TURN_PHASE, WHO_CAN_SPIN } from "../../../shared/game/enums";
import { defaultSettings } from "../../../shared/game/settings";
import type { PublicPlayer, PublicTurn, RoomSnapshot } from "../../../shared/protocol/snapshot";
import { choicesFor, describeResult, revealOf, skipLabel, TURN_STEP, turnView } from "./turnView";

const HOST_ID = "a";
const player = (id: string, seat: number, extra: Partial<PublicPlayer> = {}): PublicPlayer => ({
  id,
  seat,
  nickname: id.toUpperCase(),
  color: seat,
  avatar: seat,
  photoRev: 0,
  kind: PLAYER_KIND.DEVICE,
  controllerId: null,
  online: true,
  isHost: id === HOST_ID,
  stats: { turns: 0, truths: 0, dares: 0, done: 0, passed: 0, skipped: 0, absent: 0 },
  ...extra,
});

const turn = (extra: Partial<PublicTurn> = {}): PublicTurn => ({
  id: 3,
  phase: TURN_PHASE.PROMPT,
  spinnerId: "a",
  targetId: "b",
  spin: null,
  promptType: PROMPT_TYPE.DARE,
  prompt: { id: "p1", text: "Do ten jumping jacks.", hinglish: "Das jumping jacks karo.", type: PROMPT_TYPE.DARE, answer: null },
  skipsLeft: 2,
  passesLeft: 1,
  respinsLeft: 1,
  promptEndsAt: null,
  promptLeftMs: null,
  timedOut: false,
  askedBy: null,
  holdEndsAt: null,
  ...extra,
});

const room = (extra: Partial<RoomSnapshot> = {}, players: PublicPlayer[] = [player("a", 0), player("b", 1), player("c", 2)]): RoomSnapshot => ({
  version: 1,
  progress: { played: 0, total: 15 },
  customQuestions: { truths: 0, dares: 0, list: null },
  epoch: "e",
  code: "ABC234",
  mode: ROOM_MODE.REMOTE,
  isAdult: false,
  isPublic: false,
  joinRequests: null,
  status: ROOM_STATUS.PLAYING,
  hostId: "a",
  settings: defaultSettings(),
  players,
  turn: turn(),
  lastResult: null,
  serverNow: 0,
  expiresAt: 0,
  ...extra,
});

describe("turnView: the prompt timer", () => {
  const timed = (extra: Partial<PublicTurn> = {}) => room({ turn: turn({ promptEndsAt: 5000, ...extra }), settings: { ...defaultSettings(), turnTimerSec: 60 } });
  it("passes the timer through, including the frozen time while paused", () => {
    expect(turnView(timed(), "b")).toMatchObject({ timerSec: 60, promptEndsAt: 5000, promptLeftMs: null, timedOut: false });
    expect(turnView(timed({ promptEndsAt: null, promptLeftMs: 12_000 }), "b")).toMatchObject({ promptEndsAt: null, promptLeftMs: 12_000 });
  });
  it("is off when the room has no timer", () => {
    expect(turnView(room(), "b").timerSec).toBe(0);
  });
  it("takes Skip away when time is up, and lets the host pass for the player", () => {
    const out = timed({ promptEndsAt: null, timedOut: true });
    expect(turnView(out, "b")).toMatchObject({ canSkip: false, canPass: true, canDone: true });
    expect(turnView(out, "a")).toMatchObject({ canPass: true, canDone: true, canSkip: false });
    expect(turnView(out, "c")).toMatchObject({ canPass: false, canDone: false });
  });
  it("keeps the host from passing for the player before time is up", () => {
    expect(turnView(timed(), "a").canPass).toBe(false);
  });
});

describe("turnView: who may do what", () => {
  it("lets the picked player skip, pass and finish, and the host finish too", () => {
    expect(turnView(room(), "b")).toMatchObject({ step: TURN_STEP.PROMPT, canSkip: true, canPass: true, canDone: true, canChoose: false });
    expect(turnView(room(), "a")).toMatchObject({ canDone: true, canSkip: false, canPass: false });
    expect(turnView(room(), "c")).toMatchObject({ canDone: false, canSkip: false, canPass: false });
  });
  it("hides Skip when no skips are left, and treats null as unlimited", () => {
    expect(turnView(room({ turn: turn({ skipsLeft: 0 }) }), "b").canSkip).toBe(false);
    expect(turnView(room({ turn: turn({ skipsLeft: null }) }), "b").canSkip).toBe(true);
  });
  it("hides Pass when the player has no passes left", () => {
    expect(turnView(room({ turn: turn({ passesLeft: 0 }) }), "b").canPass).toBe(false);
    expect(turnView(room({ turn: turn({ passesLeft: 1 }) }), "b").canPass).toBe(true);
  });
  it("lets only the picked player choose, with only the allowed kinds", () => {
    const choosing = room({ turn: turn({ phase: TURN_PHASE.CHOOSING, promptType: null, prompt: null }) });
    expect(turnView(choosing, "b")).toMatchObject({ canChoose: true, canPass: true, choices: [PROMPT_TYPE.TRUTH, PROMPT_TYPE.DARE] });
    expect(turnView(choosing, "c").canChoose).toBe(false);
    const truthOnly = { ...choosing, settings: { ...choosing.settings, promptTypes: PROMPT_TYPE_RULE.TRUTH } };
    expect(turnView(truthOnly, "b").choices).toEqual([PROMPT_TYPE.TRUTH]);
  });
  it("lets a device that controls a shared-screen seat act for it", () => {
    const local = room({ mode: ROOM_MODE.LOCAL }, [player("a", 0), player("b", 1, { kind: PLAYER_KIND.LOCAL, controllerId: "a" })]);
    expect(turnView(local, "a")).toMatchObject({ canSkip: true, canPass: true, canDone: true });
  });
  it("offers Spin to the host, and to the current player only when the room allows it", () => {
    const waiting = room({ turn: turn({ phase: TURN_PHASE.AWAITING_SPIN, targetId: null, promptType: null, prompt: null, spinnerId: "b" }) });
    expect(turnView(waiting, "a").canSpin).toBe(true);
    expect(turnView(waiting, "b").canSpin).toBe(true);
    const hostOnly = { ...waiting, settings: { ...waiting.settings, whoCanSpin: WHO_CAN_SPIN.HOST } };
    expect(turnView(hostOnly, "b").canSpin).toBe(false);
    expect(turnView(waiting, "c").canSpin).toBe(false);
  });
  it("tells the host when they would be spinning in someone else's place", () => {
    const waiting = room({ turn: turn({ phase: TURN_PHASE.AWAITING_SPIN, spinnerId: "b", prompt: null, promptType: null }) });
    expect(turnView(waiting, "a")).toMatchObject({ canSpin: true, spinningFor: "B" });
    expect(turnView(waiting, "b")).toMatchObject({ canSpin: true, spinningFor: null });
    expect(turnView(waiting, "c")).toMatchObject({ canSpin: false, spinningFor: null });
    expect(turnView({ ...waiting, settings: { ...waiting.settings, whoCanSpin: WHO_CAN_SPIN.HOST } }, "a").spinningFor).toBeNull();
  });

  it("names the player when the host would be finishing their turn", () => {
    expect(turnView(room(), "a").doneFor).toBe("B");
    expect(turnView(room(), "b").doneFor).toBeNull();
  });

  it("offers Re-spin to the host only while re-spins remain", () => {
    const choosing = room({ turn: turn({ phase: TURN_PHASE.CHOOSING, promptType: null, prompt: null }) });
    expect(turnView(choosing, "a").canRespin).toBe(true);
    expect(turnView(choosing, "b").canRespin).toBe(false);
    expect(turnView(room({ turn: turn({ phase: TURN_PHASE.CHOOSING, respinsLeft: 0 }) }), "a").canRespin).toBe(false);
  });
  it("lets the host skip an offline player, never an online one", () => {
    expect(turnView(room(), "a").canMarkAbsent).toBe(false);
    const away = room({}, [player("a", 0), player("b", 1, { online: false }), player("c", 2)]);
    expect(turnView(away, "a")).toMatchObject({ canMarkAbsent: true, targetOffline: true });
    expect(turnView(away, "c").canMarkAbsent).toBe(false);
  });
  it("offers nothing while paused, and nothing outside a live game", () => {
    const paused = room({ status: ROOM_STATUS.PAUSED });
    expect(turnView(paused, "b")).toMatchObject({ paused: true, canDone: false, canSkip: false, canPass: false });
    expect(turnView(room({ status: ROOM_STATUS.LOBBY, turn: null }), "a").step).toBe(TURN_STEP.NONE);
  });
  it("passes the prompt text through", () => {
    expect(turnView(room(), "c")).toMatchObject({ promptType: PROMPT_TYPE.DARE, promptText: "Do ten jumping jacks." });
  });
  it("shows the wording in the language this reader picked, and English by default", () => {
    expect(turnView(room(), "c", PROMPT_LANGUAGE.ENGLISH).promptText).toBe("Do ten jumping jacks.");
    expect(turnView(room(), "c", PROMPT_LANGUAGE.HINGLISH).promptText).toBe("Das jumping jacks karo.");
    expect(turnView(room({ turn: null }), "c", PROMPT_LANGUAGE.HINGLISH).promptText).toBeNull();
  });
});

describe("turnView: answering a truth", () => {
  const options = [
    { text: "Tea", hinglish: "Chai" },
    { text: "Coffee", hinglish: "Coffee" },
  ];
  const spec = { mode: ANSWER_MODE.SINGLE, options };
  const truth = () => room({ turn: turn({ promptType: PROMPT_TYPE.TRUTH, prompt: { id: "p2", text: "Tea or coffee?", hinglish: "Chai ya coffee?", type: PROMPT_TYPE.TRUTH, answer: spec } }) });
  const answered = (picked: typeof options, text: string) => ({
    turnId: 2,
    targetId: "b",
    targetNickname: "Zoya",
    promptType: PROMPT_TYPE.TRUTH,
    outcome: TURN_OUTCOME.DONE,
    answer: { question: { text: "Tea or coffee?", hinglish: "Chai ya coffee?" }, picked, text },
  });

  it("offers the answer to the picked player only", () => {
    expect(turnView(truth(), "b")).toMatchObject({ canAnswer: true, answerSpec: spec, promptKey: "3:p2" });
    expect(turnView(truth(), "a").canAnswer).toBe(false);
    expect(turnView(truth(), "c").canAnswer).toBe(false);
  });
  it("offers it to the device that holds a shared-screen seat", () => {
    const players = [player("a", 0), player("b", 1, { kind: PLAYER_KIND.LOCAL, controllerId: "a" })];
    expect(turnView({ ...truth(), players }, "a").canAnswer).toBe(true);
  });
  it("offers nothing on a dare, or while paused", () => {
    expect(turnView(room(), "b")).toMatchObject({ canAnswer: false, answerSpec: null });
    expect(turnView({ ...truth(), status: ROOM_STATUS.PAUSED }, "b").canAnswer).toBe(false);
  });
  it("shows the answer before the next spin, in the reader's wording", () => {
    const next = room({ turn: turn({ phase: TURN_PHASE.AWAITING_SPIN, prompt: null, promptType: null }), lastResult: answered([options[0]!], "") });
    expect(turnView(next, "c").reveal).toEqual({ name: "Zoya", question: "Tea or coffee?", answer: "Tea" });
    expect(turnView(next, "c", PROMPT_LANGUAGE.HINGLISH).reveal).toEqual({ name: "Zoya", question: "Chai ya coffee?", answer: "Chai" });
  });
  it("shows typed words as they were written, and hides the last answer once a question is up", () => {
    expect(revealOf(answered([], "Masala chai"), PROMPT_LANGUAGE.HINGLISH)?.answer).toBe("Masala chai");
    expect(turnView({ ...truth(), lastResult: answered([], "Masala chai") }, "c").reveal).toBeNull();
  });
});

describe("copy", () => {
  it("describes every way a turn can end", () => {
    const base = { turnId: 1, targetId: "b", targetNickname: "Zoya", answer: null };
    expect(describeResult({ ...base, promptType: PROMPT_TYPE.DARE, outcome: TURN_OUTCOME.DONE })).toBe("Zoya did the dare.");
    expect(describeResult({ ...base, promptType: PROMPT_TYPE.TRUTH, outcome: TURN_OUTCOME.DONE })).toBe("Zoya answered the truth.");
    expect(describeResult({ ...base, promptType: null, outcome: TURN_OUTCOME.PASSED })).toBe("Zoya passed.");
    expect(describeResult({ ...base, promptType: null, outcome: TURN_OUTCOME.ABSENT })).toMatch(/away/);
    expect(describeResult({ ...base, promptType: null, outcome: TURN_OUTCOME.LEFT })).toMatch(/left/);
  });
  it("labels skips and choices", () => {
    expect(skipLabel(null)).toBe("Skip");
    expect(skipLabel(2)).toBe("Skip (2 left)");
    expect(choicesFor(PROMPT_TYPE_RULE.DARE)).toEqual([PROMPT_TYPE.DARE]);
  });
});
