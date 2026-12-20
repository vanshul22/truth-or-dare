import { describe, expect, it } from "vitest";
import { DECKS } from "../game/decks";
import { DECK_ID, DECK_IDS, PROMPT_AUDIENCE, PROMPT_SETTING, PROMPT_TYPE } from "../game/enums";
import { ISSUE_CODE, SEVERITY } from "./issues";
import { loadBlocklist, loadDeckFiles, loadLibrary } from "./library";
import { checkLaunchReadiness } from "./balance";
import { lintLibrary } from "./lint";

/** The real authored files, held to the same gates CI runs through `pnpm content:check`. */
describe("the authored library", () => {
  const files = loadDeckFiles();

  it("has one file per deck", () => {
    expect(files.map((file) => file.deck).sort()).toEqual([...DECK_IDS].sort());
  });

  it("passes every structural and wording gate", () => {
    const errors = lintLibrary(files, loadBlocklist()).filter((issue) => issue.severity === SEVERITY.ERROR);
    expect(errors).toEqual([]);
  });

  it("keeps 18+ prompts out of decks and rooms that must not have them", () => {
    for (const file of files) {
      const info = DECKS[file.deck];
      for (const prompt of file.prompts) {
        if (info.adultOnly) expect(prompt.audience).toBe(PROMPT_AUDIENCE.ADULT);
        if (!info.adultOnly && !info.hasAdultPool) expect(prompt.audience).toBe(PROMPT_AUDIENCE.ALL);
      }
    }
  });

  it("meets the launch targets: volume, truth/dare balance, no thin cells, no coverage holes", () => {
    expect(checkLaunchReadiness(loadLibrary())).toEqual([]);
    expect(loadLibrary()).toHaveLength(1160);
  });

  it("loads into engine prompts with the deck filled in and no editorial fields", () => {
    const library = loadLibrary();
    expect(library).toHaveLength(files.reduce((sum, file) => sum + file.prompts.length, 0));
    for (const prompt of library) {
      expect(Object.keys(prompt).sort()).toEqual(["answer", "audience", "deck", "difficulty", "hinglish", "id", "minPlayers", "setting", "text", "type"]);
    }
  });
});

describe("the real blocklist", () => {
  const blocklist = loadBlocklist();
  const base = loadDeckFiles().find((file) => file.deck === DECK_ID.GROUP_NORMAL);
  const sample = base?.prompts[0];

  const lintWith = (text: string, overrides: Partial<NonNullable<typeof sample>> = {}) => {
    if (!base || !sample) throw new Error("seed deck missing");
    return lintLibrary([{ deck: base.deck, prompts: [{ ...sample, text, ...overrides }] }], blocklist).map((issue) => issue.code);
  };

  it("flags adult wording in an all-ages prompt", () => {
    expect(lintWith("What is your most unusual hangover cure?")).toEqual([ISSUE_CODE.ADULT_TERM_IN_ALL_AUDIENCE]);
  });

  it("flags banned wording and physical wording marked as any-setting", () => {
    expect(lintWith("Share your password with the whole group.")).toContain(ISSUE_CODE.BANNED_TERM);
    expect(lintWith("Give the person on your left a hug.", { type: PROMPT_TYPE.DARE, setting: PROMPT_SETTING.ANY })).toContain(
      ISSUE_CODE.CONTACT_NEEDS_IN_PERSON,
    );
  });

  it("does not flag innocent words that contain a listed word", () => {
    expect(lintWith("Describe the bravest thing you did on a stripe-patterned beach day?")).toEqual([]);
  });

  it("does not mistake the Hinglish word for a story, or \"huge\", for physical contact", () => {
    expect(lintWith("Tell a huge story about your week.", { type: PROMPT_TYPE.DARE, hinglish: "Apne hafte ka ek bada kissa sunao." })).toEqual([]);
  });
});
