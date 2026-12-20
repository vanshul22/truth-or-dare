import { describe, expect, it } from "vitest";
import { DECKS } from "../game/decks";
import { DECK_ID, DECK_IDS, DIFFICULTY, PROMPT_AUDIENCE, PROMPT_SETTING, PROMPT_TYPE, ROOM_MODE, type DeckId, type Difficulty } from "../game/enums";
import type { Prompt } from "../game/prompts";
import { checkLaunchReadiness, findCoverageHoles, formatBalanceReport, LAUNCH_TARGETS, MIN_PER_CELL, summarize } from "./balance";
import { ISSUE_CODE } from "./issues";

let serial = 0;
function make(deck: DeckId, over: Partial<Prompt> = {}): Prompt {
  serial++;
  const info = DECKS[deck];
  return {
    id: `${deck}-${serial}`,
    deck,
    type: PROMPT_TYPE.TRUTH,
    difficulty: info.difficulties[0] as Difficulty,
    setting: PROMPT_SETTING.ANY,
    audience: info.adultOnly ? PROMPT_AUDIENCE.ADULT : PROMPT_AUDIENCE.ALL,
    minPlayers: 2,
    text: `Prompt ${serial}`,
    hinglish: `Prompt hinglish ${serial}`,
    answer: null,
    ...over,
  };
}

/** A library that exactly meets the launch targets, spread evenly over difficulties and types. */
function launchLibrary(): Prompt[] {
  const prompts: Prompt[] = [];
  for (const deck of DECK_IDS) {
    const info = DECKS[deck];
    const target = LAUNCH_TARGETS[deck];
    const mainCount = info.adultOnly ? target.adult : target.base;
    for (let i = 0; i < mainCount; i++) {
      prompts.push(
        make(deck, {
          type: i % 2 === 0 ? PROMPT_TYPE.TRUTH : PROMPT_TYPE.DARE,
          difficulty: info.difficulties[Math.floor(i / 2) % info.difficulties.length] as Difficulty,
        }),
      );
    }
    if (!info.adultOnly) {
      for (let i = 0; i < target.adult; i++) {
        prompts.push(make(deck, { audience: PROMPT_AUDIENCE.ADULT, type: i % 2 === 0 ? PROMPT_TYPE.TRUTH : PROMPT_TYPE.DARE }));
      }
    }
  }
  return prompts;
}

describe("summarize", () => {
  it("counts the main pool, the 18+ pool, settings and cells per deck", () => {
    const deck = DECK_ID.FRIENDS_BOLD;
    const prompts = [
      make(deck),
      make(deck, { type: PROMPT_TYPE.DARE, setting: PROMPT_SETTING.IN_PERSON }),
      make(deck, { audience: PROMPT_AUDIENCE.ADULT }),
    ];
    const summary = summarize(prompts).find((entry) => entry.deck === deck);
    expect(summary?.base).toEqual({ truth: 1, dare: 1 });
    expect(summary?.adult).toEqual({ truth: 1, dare: 0 });
    expect(summary?.setting).toEqual({ any: 2, "in-person": 1, remote: 0 });
    expect(summary?.cells.medium).toEqual({ truth: 1, dare: 1 });
  });

  it("treats every prompt of an 18+ deck as its main pool", () => {
    const summary = summarize([make(DECK_ID.COUPLES_BOLD)]).find((entry) => entry.deck === DECK_ID.COUPLES_BOLD);
    expect(summary?.base.truth).toBe(1);
    expect(summary?.adult).toEqual({ truth: 0, dare: 0 });
  });
});

describe("findCoverageHoles", () => {
  it("finds nothing in a library with an any-setting prompt in every cell", () => {
    expect(findCoverageHoles(launchLibrary())).toEqual([]);
  });

  it("reports every cell of an empty library, skipping 18+ decks in all-ages rooms", () => {
    const holes = findCoverageHoles([]);
    expect(holes.some((hole) => hole.deck === DECK_ID.COUPLES_BOLD && !hole.isAdultRoom)).toBe(false);
    expect(holes.some((hole) => hole.deck === DECK_ID.COUPLES_BOLD && hole.isAdultRoom)).toBe(true);
    // 3 modes x 2 types x each difficulty, for 6 decks in both room kinds plus couples-bold in 18+ rooms
    const levels = DECK_IDS.reduce((sum, deck) => sum + DECKS[deck].difficulties.length, 0);
    const couplesBoldLevels = DECKS[DECK_ID.COUPLES_BOLD].difficulties.length;
    expect(holes).toHaveLength(3 * 2 * (2 * levels - couplesBoldLevels));
  });

  it("needs an any-setting prompt for mixed rooms", () => {
    const library = launchLibrary().map((prompt) => ({ ...prompt, setting: PROMPT_SETTING.IN_PERSON }));
    const holes = findCoverageHoles(library);
    expect(holes.every((hole) => hole.mode !== ROOM_MODE.LOCAL)).toBe(true);
    expect(holes.some((hole) => hole.mode === ROOM_MODE.MIXED)).toBe(true);
    expect(holes.some((hole) => hole.mode === ROOM_MODE.REMOTE)).toBe(true);
  });

  it("does not count a prompt for a group smaller than its minimum", () => {
    const library = launchLibrary().map((prompt) => ({ ...prompt, minPlayers: 3 }));
    expect(findCoverageHoles(library).length).toBeGreaterThan(0);
  });

  it("does not let an 18+ prompt fill a hole in an all-ages room", () => {
    const only = [make(DECK_ID.FRIENDS_BOLD, { audience: PROMPT_AUDIENCE.ADULT })];
    const holes = findCoverageHoles(only);
    const coveredInAdultRoom = !holes.some(
      (hole) => hole.deck === DECK_ID.FRIENDS_BOLD && hole.isAdultRoom && hole.mode === ROOM_MODE.MIXED && hole.type === PROMPT_TYPE.TRUTH && hole.difficulty === DIFFICULTY.MEDIUM,
    );
    const coveredInAllAgesRoom = !holes.some(
      (hole) => hole.deck === DECK_ID.FRIENDS_BOLD && !hole.isAdultRoom && hole.mode === ROOM_MODE.MIXED && hole.type === PROMPT_TYPE.TRUTH && hole.difficulty === DIFFICULTY.MEDIUM,
    );
    expect(coveredInAdultRoom).toBe(true);
    expect(coveredInAllAgesRoom).toBe(false);
  });
});

describe("checkLaunchReadiness", () => {
  it("accepts a library that meets every target", () => {
    expect(checkLaunchReadiness(launchLibrary())).toEqual([]);
  });

  it("flags a small library on every gate", () => {
    const codes = new Set(checkLaunchReadiness([make(DECK_ID.FRIENDS_NORMAL)]).map((issue) => issue.code));
    expect(codes).toEqual(new Set([ISSUE_CODE.BELOW_LAUNCH_TARGET, ISSUE_CODE.UNBALANCED_TYPES, ISSUE_CODE.THIN_CELL, ISSUE_CODE.COVERAGE_HOLE]));
  });

  it("flags a missing 18+ pool", () => {
    const library = launchLibrary().filter((prompt) => !(prompt.deck === DECK_ID.GROUP_BOLD && prompt.audience === PROMPT_AUDIENCE.ADULT));
    const issues = checkLaunchReadiness(library);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toContain("18+ pool has 0");
  });

  it("flags a lopsided truth/dare split", () => {
    const library = launchLibrary().map((prompt) =>
      prompt.deck === DECK_ID.FRIENDS_NORMAL ? { ...prompt, type: PROMPT_TYPE.TRUTH } : prompt,
    );
    const codes = checkLaunchReadiness(library).map((issue) => issue.code);
    expect(codes).toContain(ISSUE_CODE.UNBALANCED_TYPES);
  });

  it("flags thin (type, difficulty) cells", () => {
    const library = launchLibrary();
    const cell = library.filter((prompt) => prompt.deck === DECK_ID.FRIENDS_NORMAL && prompt.type === PROMPT_TYPE.DARE && prompt.difficulty === DIFFICULTY.EASY);
    const keep = new Set(cell.slice(0, MIN_PER_CELL - 1).map((prompt) => prompt.id));
    const trimmed = library.filter((prompt) => !cell.includes(prompt) || keep.has(prompt.id));
    const issues = checkLaunchReadiness(trimmed).filter((issue) => issue.code === ISSUE_CODE.THIN_CELL);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toContain("easy dares");
  });
});

describe("formatBalanceReport", () => {
  it("lists every deck with its progress and the total", () => {
    const report = formatBalanceReport(launchLibrary());
    for (const deck of DECK_IDS) expect(report).toContain(deck);
    expect(report).toContain("110/110");
    expect(report).toContain("20/20");
    expect(report).toContain("total: 1160 prompts");
  });
});
