import { describe, expect, it } from "vitest";
import { DECK_ID, DIFFICULTY, PROMPT_AUDIENCE, PROMPT_SETTING, PROMPT_TYPE, type DeckId } from "../game/enums";
import { ANSWER_MODE } from "../game/answers";
import { ISSUE_CODE, type IssueCode } from "./issues";
import { lintLibrary } from "./lint";
import type { Blocklist, ContentPrompt, DeckFile } from "./schema";

const BLOCKLIST: Blocklist = {
  banned: { violence: ["murder*"], privacy: ["password*"], unfinished: ["todo"] },
  adultOnly: ["sex*", "hangover", "turn on", "strip"],
  contact: ["kiss*", "touch*", "hold hands"],
};

/** Distinct on purpose: the near-duplicate check would otherwise flag the fixtures themselves. */
const SENTENCES = [
  "Which country would you move to tomorrow, and why?",
  "What was the first concert you ever went to?",
  "Describe your perfect lazy Sunday in detail.",
  "Who taught you to ride a bicycle?",
  "Name a film you can quote from start to finish.",
  "What is the strangest food you have ever tried?",
  "Which school subject do you wish you had paid attention to?",
  "Tell us about your most memorable birthday cake.",
  "What would your superhero name be?",
  "Which chore do you secretly enjoy doing?",
  "When did you last laugh until you cried?",
  "What hobby would you take up with unlimited free time?",
];
const HINGLISH = [
  "Kal kis country mein shift hona chahoge, aur kyun?",
  "Tumne pehla concert kaunsa dekha tha?",
  "Apna perfect aaram wala Sunday detail mein batao.",
  "Tumhe cycle chalana kisne sikhaya?",
  "Ek film batao jiske dialogues tumhe shuru se aakhir tak yaad hain.",
  "Sabse ajeeb cheez kya khayi hai tumne?",
  "School ka kaunsa subject tumhe dhyaan se padhna chahiye tha?",
  "Apne sabse yaadgaar birthday cake ke baare mein batao.",
  "Tumhara superhero naam kya hota?",
  "Kaunsa ghar ka kaam tumhe chupke se pasand hai?",
  "Aakhri baar kab itna hase ki aansu aa gaye?",
  "Unlimited free time mein kaunsa hobby shuru karoge?",
];
let counter = 0;
function prompt(deck: DeckId, overrides: Partial<ContentPrompt> = {}): ContentPrompt {
  counter++;
  const made: ContentPrompt = {
    id: `${deck}-t-${String(counter).padStart(3, "0")}`,
    type: PROMPT_TYPE.TRUTH,
    difficulty: DIFFICULTY.EASY,
    setting: PROMPT_SETTING.ANY,
    audience: PROMPT_AUDIENCE.ALL,
    minPlayers: 2,
    text: SENTENCES[counter % SENTENCES.length] ?? "Fallback sentence for the fixtures?",
    hinglish: HINGLISH[counter % HINGLISH.length] ?? "Fixtures ke liye ek alag sentence hai?",
    tags: [],
    rev: 1,
    ...overrides,
  };
  // A dare is never phrased as a question, in either wording, unless a test asks for it.
  if (made.type === PROMPT_TYPE.DARE && overrides.hinglish === undefined) made.hinglish = made.hinglish.replace(/\?$/, ".");
  return made;
}
const file = (deck: DeckId, ...prompts: ContentPrompt[]): DeckFile => ({ deck, prompts });
const codes = (files: DeckFile[]): IssueCode[] => lintLibrary(files, BLOCKLIST).map((issue) => issue.code);

describe("lintLibrary", () => {
  it("passes a clean library", () => {
    const normal = DECK_ID.FRIENDS_NORMAL;
    expect(codes([file(normal, prompt(normal), prompt(normal, { type: PROMPT_TYPE.DARE, text: "Hop on one leg for ten seconds.", hinglish: "Das second tak ek pair par kudo." }))])).toEqual([]);
  });

  describe("ids and decks", () => {
    it("rejects an id used twice, even across decks", () => {
      const a = prompt(DECK_ID.FRIENDS_NORMAL, { id: "friends-normal-t-900" });
      const b = prompt(DECK_ID.FRIENDS_NORMAL, { id: "friends-normal-t-900", text: "A completely different sentence about trains!" });
      expect(codes([file(DECK_ID.FRIENDS_NORMAL, a, b)])).toEqual([ISSUE_CODE.DUPLICATE_ID]);
    });

    it("rejects an id that does not start with its deck", () => {
      const wrong = prompt(DECK_ID.FRIENDS_NORMAL, { id: "group-normal-t-001" });
      expect(codes([file(DECK_ID.FRIENDS_NORMAL, wrong)])).toEqual([ISSUE_CODE.ID_WRONG_PREFIX]);
    });

    it("rejects two files for one deck", () => {
      expect(codes([file(DECK_ID.GROUP_NORMAL), file(DECK_ID.GROUP_NORMAL)])).toEqual([ISSUE_CODE.DUPLICATE_DECK_FILE]);
    });

    it("rejects a difficulty the deck does not have", () => {
      const extreme = prompt(DECK_ID.FRIENDS_NORMAL, { difficulty: DIFFICULTY.EXTRA_EXTREME });
      expect(codes([file(DECK_ID.FRIENDS_NORMAL, extreme)])).toEqual([ISSUE_CODE.DIFFICULTY_NOT_IN_DECK]);
    });
  });

  describe("Hinglish wording", () => {
    it("rejects a Hinglish line that is the English line again", () => {
      const same = prompt(DECK_ID.FRIENDS_NORMAL);
      same.hinglish = same.text;
      expect(codes([file(DECK_ID.FRIENDS_NORMAL, same)])).toEqual([ISSUE_CODE.HINGLISH_SAME_AS_ENGLISH]);
    });

    it("holds the Hinglish line to the same blocklists", () => {
      const normal = DECK_ID.FRIENDS_NORMAL;
      expect(codes([file(normal, prompt(normal, { hinglish: "Apna password sabko bata do." }))])).toEqual([ISSUE_CODE.BANNED_TERM]);
      expect(codes([file(normal, prompt(normal, { hinglish: "Apna sabse bura hangover batao." }))])).toEqual([ISSUE_CODE.ADULT_TERM_IN_ALL_AUDIENCE]);
      expect(codes([file(normal, prompt(normal, { hinglish: "Apne dost ko ek kiss do." }))])).toEqual([ISSUE_CODE.CONTACT_NEEDS_IN_PERSON]);
    });

    it("says which wording a problem is in", () => {
      const normal = DECK_ID.FRIENDS_NORMAL;
      const messages = lintLibrary([file(normal, prompt(normal, { hinglish: "Apna password sabko bata do." }))], BLOCKLIST).map((issue) => issue.message);
      expect(messages.some((message) => message.includes("(Hinglish)"))).toBe(true);
    });

    it("applies the dare rule to the Hinglish line too", () => {
      const dare = prompt(DECK_ID.GROUP_NORMAL, { type: PROMPT_TYPE.DARE, text: "Hop on one leg for ten seconds.", hinglish: "Kya tum ek pair par kud sakte ho?" });
      expect(codes([file(DECK_ID.GROUP_NORMAL, dare)])).toEqual([ISSUE_CODE.DARE_IS_QUESTION]);
    });
  });

  describe("answer options", () => {
    const normal = DECK_ID.FRIENDS_NORMAL;
    const single = (...pairs: [string, string][]) => ({ mode: ANSWER_MODE.SINGLE, options: pairs.map(([text, hinglish]) => ({ text, hinglish })) });

    it("allows them on truths only", () => {
      const answer = single(["Tea", "Chai"], ["Coffee", "Coffee"]);
      expect(codes([file(normal, prompt(normal, { answer }))])).toEqual([]);
      const dare = prompt(normal, { type: PROMPT_TYPE.DARE, text: "Hop on one leg for ten seconds.", answer });
      expect(codes([file(normal, dare)])).toEqual([ISSUE_CODE.ANSWER_ON_DARE]);
    });

    it("rejects options that read the same, in either language", () => {
      const answer = single(["Tea", "Chai"], ["Coffee", "chai"]);
      expect(codes([file(normal, prompt(normal, { answer }))])).toEqual([ISSUE_CODE.DUPLICATE_OPTION]);
    });

    it("holds options to the blocklists", () => {
      expect(codes([file(normal, prompt(normal, { answer: single(["A password", "Chai"], ["Coffee", "Coffee"]) }))])).toEqual([ISSUE_CODE.BANNED_TERM]);
      expect(codes([file(normal, prompt(normal, { answer: single(["Tea", "Chai"], ["Hangover", "Coffee"]) }))])).toEqual([ISSUE_CODE.ADULT_TERM_IN_ALL_AUDIENCE]);
    });
  });

  describe("18+ placement", () => {
    it("requires every prompt in an 18+ deck to be adult", () => {
      const open = prompt(DECK_ID.COUPLES_BOLD, { difficulty: DIFFICULTY.MEDIUM });
      expect(codes([file(DECK_ID.COUPLES_BOLD, open)])).toEqual([ISSUE_CODE.AUDIENCE_MUST_BE_ADULT]);
    });

    it("refuses adult prompts in a deck with no 18+ pool", () => {
      const adult = prompt(DECK_ID.COUPLES_LOVE, { audience: PROMPT_AUDIENCE.ADULT });
      expect(codes([file(DECK_ID.COUPLES_LOVE, adult)])).toEqual([ISSUE_CODE.AUDIENCE_NOT_ALLOWED_IN_DECK]);
    });

    it("allows adult prompts in a deck with an 18+ pool", () => {
      const adult = prompt(DECK_ID.FRIENDS_BOLD, { audience: PROMPT_AUDIENCE.ADULT, difficulty: DIFFICULTY.HARD });
      expect(codes([file(DECK_ID.FRIENDS_BOLD, adult)])).toEqual([]);
    });

    it("rejects adult wording in an all-ages prompt, even in an 18+ pool deck", () => {
      const bad = prompt(DECK_ID.FRIENDS_BOLD, { text: "What is your worst hangover story?", difficulty: DIFFICULTY.HARD });
      expect(codes([file(DECK_ID.FRIENDS_BOLD, bad)])).toEqual([ISSUE_CODE.ADULT_TERM_IN_ALL_AUDIENCE]);
    });

    it("allows the same wording once the prompt is adult", () => {
      const ok = prompt(DECK_ID.FRIENDS_BOLD, { text: "What is your worst hangover story?", difficulty: DIFFICULTY.HARD, audience: PROMPT_AUDIENCE.ADULT });
      expect(codes([file(DECK_ID.FRIENDS_BOLD, ok)])).toEqual([]);
    });

    it("matches multi-word terms, prefixes and whole words only", () => {
      const normal = DECK_ID.FRIENDS_NORMAL;
      const phrase = prompt(normal, { text: "What can really turn on your sense of humour?" });
      const prefix = prompt(normal, { text: "Describe a very sexy hat you once owned." });
      const innocent = prompt(normal, { text: "Describe the best stripe pattern you have ever seen?" });
      const results = lintLibrary([file(normal, phrase, prefix, innocent)], BLOCKLIST);
      expect(results.map((issue) => issue.where)).toEqual([phrase.id, prefix.id]);
    });
  });

  describe("banned terms", () => {
    it("rejects banned words in any prompt, adult or not", () => {
      const open = prompt(DECK_ID.FRIENDS_BOLD, { text: "Plan a murder mystery night for the group?", difficulty: DIFFICULTY.HARD });
      const adult = prompt(DECK_ID.FRIENDS_BOLD, { text: "Say your password out loud to everyone?", difficulty: DIFFICULTY.HARD, audience: PROMPT_AUDIENCE.ADULT });
      expect(codes([file(DECK_ID.FRIENDS_BOLD, open, adult)])).toEqual([ISSUE_CODE.BANNED_TERM, ISSUE_CODE.BANNED_TERM]);
    });

    it("names the category and the term", () => {
      const open = prompt(DECK_ID.FRIENDS_NORMAL, { text: "Finish the TODO list before the game ends." });
      const [found] = lintLibrary([file(DECK_ID.FRIENDS_NORMAL, open)], BLOCKLIST);
      expect(found?.message).toContain("todo");
      expect(found?.message).toContain("unfinished");
    });

    it("sees through punctuation and letter case", () => {
      const open = prompt(DECK_ID.FRIENDS_NORMAL, { text: "Whisper your PASSWORD! to the person next to you." });
      expect(codes([file(DECK_ID.FRIENDS_NORMAL, open)])).toContain(ISSUE_CODE.BANNED_TERM);
    });
  });

  describe("physical prompts", () => {
    it("requires in-person for contact wording", () => {
      const any = prompt(DECK_ID.GROUP_NORMAL, { text: "Try to make someone laugh without touching anything.", type: PROMPT_TYPE.DARE });
      const remote = prompt(DECK_ID.GROUP_NORMAL, { text: "Blow a kiss to everybody on the call.", type: PROMPT_TYPE.DARE, setting: PROMPT_SETTING.REMOTE });
      const inPerson = prompt(DECK_ID.GROUP_NORMAL, { text: "Hold hands with the person on your left.", type: PROMPT_TYPE.DARE, setting: PROMPT_SETTING.IN_PERSON });
      expect(codes([file(DECK_ID.GROUP_NORMAL, any, remote, inPerson)])).toEqual([
        ISSUE_CODE.CONTACT_NEEDS_IN_PERSON,
        ISSUE_CODE.CONTACT_NEEDS_IN_PERSON,
      ]);
    });
  });

  describe("dares", () => {
    it("rejects a dare phrased as a question, but not a truth", () => {
      const dare = prompt(DECK_ID.GROUP_NORMAL, { type: PROMPT_TYPE.DARE, text: "Can you stand on one leg for a minute?" });
      expect(codes([file(DECK_ID.GROUP_NORMAL, dare)])).toEqual([ISSUE_CODE.DARE_IS_QUESTION]);
    });
  });

  describe("near duplicates", () => {
    it("flags reworded copies of the same type", () => {
      const a = prompt(DECK_ID.FRIENDS_NORMAL, { text: "What is the most embarrassing song on your playlist?" });
      const b = prompt(DECK_ID.GROUP_NORMAL, { text: "What's the most embarrassing song in your playlist?" });
      const results = lintLibrary([file(DECK_ID.FRIENDS_NORMAL, a), file(DECK_ID.GROUP_NORMAL, b)], BLOCKLIST);
      expect(results.map((issue) => issue.code)).toEqual([ISSUE_CODE.NEAR_DUPLICATE]);
      expect(results[0]?.where).toBe(b.id);
      expect(results[0]?.message).toContain(a.id);
    });

    it("ignores similar text of a different type and distinct prompts", () => {
      const truth = prompt(DECK_ID.FRIENDS_NORMAL, { text: "Sing the chorus of your favourite song out loud." });
      const dare = prompt(DECK_ID.FRIENDS_NORMAL, { type: PROMPT_TYPE.DARE, text: "Sing the chorus of your favourite song out loud!" });
      const other = prompt(DECK_ID.FRIENDS_NORMAL, { text: "Which country would you move to tomorrow, and why?" });
      expect(codes([file(DECK_ID.FRIENDS_NORMAL, truth, dare, other)])).toEqual([]);
    });
  });
});
