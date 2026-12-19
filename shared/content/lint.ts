import { DECKS } from "../game/decks";
import { PROMPT_AUDIENCE, PROMPT_SETTING, PROMPT_TYPE } from "../game/enums";
import { ISSUE_CODE, SEVERITY, type Issue, type IssueCode } from "./issues";
import type { Blocklist, ContentPrompt, DeckFile } from "./schema";
import { jaccard, normalizeForComparison, trigrams } from "./similarity";

/** Two prompts of the same type this similar (character trigrams) are treated as the same prompt. */
export const NEAR_DUPLICATE_THRESHOLD = 0.75;

const WORD_CHARACTER = "[\\p{L}\\p{N}]";

/** A term as a matcher over normalised text: whole words, or any word ending when the term ends with `*`. */
function termMatcher(term: string): RegExp {
  const prefixOnly = term.endsWith("*");
  const body = normalizeForComparison(prefixOnly ? term.slice(0, -1) : term).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const tail = prefixOnly ? "" : `(?!${WORD_CHARACTER})`;
  return new RegExp(`(?<!${WORD_CHARACTER})${body}${tail}`, "u");
}

export type Matchers = { term: string; matcher: RegExp }[];
export const compile = (terms: readonly string[]): Matchers => terms.map((term) => ({ term, matcher: termMatcher(term) }));

/** The first listed term found in the text, if any. */
export function findTerm(normalizedText: string, matchers: Matchers): string | undefined {
  return matchers.find(({ matcher }) => matcher.test(normalizedText))?.term;
}

function issue(code: IssueCode, where: string, message: string, severity: Issue["severity"] = SEVERITY.ERROR): Issue {
  return { code, severity, where, message };
}

/** Checks everything a schema cannot: placement, wording rules and duplicates across the whole library. */
export function lintLibrary(files: readonly DeckFile[], blocklist: Blocklist): Issue[] {
  const issues: Issue[] = [];
  const banned = Object.entries(blocklist.banned).map(([category, terms]) => ({ category, matchers: compile(terms) }));
  const adultOnly = compile(blocklist.adultOnly);
  const contact = compile(blocklist.contact);

  const seenDecks = new Set<string>();
  const seenIds = new Map<string, string>();
  const everything: { deck: string; prompt: ContentPrompt }[] = [];

  for (const file of files) {
    if (seenDecks.has(file.deck)) {
      issues.push(issue(ISSUE_CODE.DUPLICATE_DECK_FILE, file.deck, `Deck "${file.deck}" appears in more than one file.`));
    }
    seenDecks.add(file.deck);
    const deck = DECKS[file.deck];

    for (const prompt of file.prompts) {
      everything.push({ deck: file.deck, prompt });
      const where = prompt.id;
      const normalized = normalizeForComparison(prompt.text);
      const normalizedHinglish = normalizeForComparison(prompt.hinglish);

      const firstSeen = seenIds.get(prompt.id);
      if (firstSeen !== undefined) {
        issues.push(issue(ISSUE_CODE.DUPLICATE_ID, where, `Id is already used in deck "${firstSeen}".`));
      }
      seenIds.set(prompt.id, file.deck);
      if (!prompt.id.startsWith(`${file.deck}-`)) {
        issues.push(issue(ISSUE_CODE.ID_WRONG_PREFIX, where, `Ids in this deck must start with "${file.deck}-".`));
      }
      if (!deck.difficulties.includes(prompt.difficulty)) {
        issues.push(
          issue(ISSUE_CODE.DIFFICULTY_NOT_IN_DECK, where, `Difficulty "${prompt.difficulty}" is not one of ${deck.label}'s levels.`),
        );
      }

      if (deck.adultOnly && prompt.audience !== PROMPT_AUDIENCE.ADULT) {
        issues.push(issue(ISSUE_CODE.AUDIENCE_MUST_BE_ADULT, where, `${deck.label} is an 18+ deck: every prompt must have audience "adult".`));
      }
      if (!deck.adultOnly && !deck.hasAdultPool && prompt.audience === PROMPT_AUDIENCE.ADULT) {
        issues.push(issue(ISSUE_CODE.AUDIENCE_NOT_ALLOWED_IN_DECK, where, `${deck.label} has no 18+ pool: audience must be "all".`));
      }

      if (prompt.answer) {
        if (prompt.type === PROMPT_TYPE.DARE) issues.push(issue(ISSUE_CODE.ANSWER_ON_DARE, where, "Only truths take answer options."));
        for (const language of [prompt.answer.options.map((option) => option.text), prompt.answer.options.map((option) => option.hinglish)]) {
          const plain = language.map(normalizeForComparison);
          if (new Set(plain).size !== plain.length) issues.push(issue(ISSUE_CODE.DUPLICATE_OPTION, where, "Two answer options read the same."));
          for (const option of plain) {
            const blocked = banned.map(({ matchers }) => findTerm(option, matchers)).find((hit) => hit !== undefined);
            if (blocked !== undefined) issues.push(issue(ISSUE_CODE.BANNED_TERM, where, `An answer option contains "${blocked}", which is never allowed.`));
            const adult = prompt.audience === PROMPT_AUDIENCE.ALL ? findTerm(option, adultOnly) : undefined;
            if (adult !== undefined) issues.push(issue(ISSUE_CODE.ADULT_TERM_IN_ALL_AUDIENCE, where, `An answer option contains "${adult}": adult wording belongs in an "adult" prompt.`));
          }
        }
      }
      if (normalizedHinglish === normalized) {
        issues.push(issue(ISSUE_CODE.HINGLISH_SAME_AS_ENGLISH, where, "The Hinglish wording is identical to the English one: translate it."));
      }

      // Both wordings are held to the same rules, so a Hinglish line can never say what the English one may not.
      for (const { label, text, plain } of [
        { label: "", text: prompt.text, plain: normalized },
        { label: " (Hinglish)", text: prompt.hinglish, plain: normalizedHinglish },
      ]) {
        for (const { category, matchers } of banned) {
          const hit = findTerm(plain, matchers);
          if (hit !== undefined) issues.push(issue(ISSUE_CODE.BANNED_TERM, where, `Contains "${hit}" (${category})${label}, which is never allowed.`));
        }
        if (prompt.audience === PROMPT_AUDIENCE.ALL) {
          const hit = findTerm(plain, adultOnly);
          if (hit !== undefined) {
            issues.push(issue(ISSUE_CODE.ADULT_TERM_IN_ALL_AUDIENCE, where, `Contains "${hit}"${label}: adult wording belongs in an "adult" prompt.`));
          }
        }
        if (prompt.setting !== PROMPT_SETTING.IN_PERSON) {
          const hit = findTerm(plain, contact);
          if (hit !== undefined) {
            issues.push(issue(ISSUE_CODE.CONTACT_NEEDS_IN_PERSON, where, `Contains "${hit}"${label}: physical prompts must have setting "in-person".`));
          }
        }
        if (prompt.type === PROMPT_TYPE.DARE && text.endsWith("?")) {
          issues.push(issue(ISSUE_CODE.DARE_IS_QUESTION, where, `A dare is an action, not a question${label}: reword it or make it a truth.`));
        }
      }
    }
  }

  issues.push(...nearDuplicates(everything));
  return issues;
}

/** Every pair of same-type prompts, across all decks, whose trigram similarity reaches the threshold. */
function nearDuplicates(items: readonly { deck: string; prompt: ContentPrompt }[]): Issue[] {
  const issues: Issue[] = [];
  const grams = items.map(({ prompt }) => trigrams(prompt.text));
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i];
      const b = items[j];
      const gramsA = grams[i];
      const gramsB = grams[j];
      if (!a || !b || !gramsA || !gramsB || a.prompt.type !== b.prompt.type) continue;
      const similarity = jaccard(gramsA, gramsB);
      if (similarity >= NEAR_DUPLICATE_THRESHOLD) {
        issues.push(
          issue(
            ISSUE_CODE.NEAR_DUPLICATE,
            b.prompt.id,
            `${Math.round(similarity * 100)}% similar to "${a.prompt.id}" (limit ${Math.round(NEAR_DUPLICATE_THRESHOLD * 100)}%).`,
          ),
        );
      }
    }
  }
  return issues;
}
