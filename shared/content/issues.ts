import type { ValueOf } from "../game/enums";

export const ISSUE_CODE = {
  DUPLICATE_ID: "DUPLICATE_ID",
  ID_WRONG_PREFIX: "ID_WRONG_PREFIX",
  DUPLICATE_DECK_FILE: "DUPLICATE_DECK_FILE",
  DIFFICULTY_NOT_IN_DECK: "DIFFICULTY_NOT_IN_DECK",
  AUDIENCE_MUST_BE_ADULT: "AUDIENCE_MUST_BE_ADULT",
  AUDIENCE_NOT_ALLOWED_IN_DECK: "AUDIENCE_NOT_ALLOWED_IN_DECK",
  ADULT_TERM_IN_ALL_AUDIENCE: "ADULT_TERM_IN_ALL_AUDIENCE",
  BANNED_TERM: "BANNED_TERM",
  CONTACT_NEEDS_IN_PERSON: "CONTACT_NEEDS_IN_PERSON",
  DARE_IS_QUESTION: "DARE_IS_QUESTION",
  NEAR_DUPLICATE: "NEAR_DUPLICATE",
  BELOW_LAUNCH_TARGET: "BELOW_LAUNCH_TARGET",
  UNBALANCED_TYPES: "UNBALANCED_TYPES",
  THIN_CELL: "THIN_CELL",
  COVERAGE_HOLE: "COVERAGE_HOLE",
} as const;
export type IssueCode = ValueOf<typeof ISSUE_CODE>;

export const SEVERITY = { ERROR: "error", WARNING: "warning" } as const;
export type Severity = ValueOf<typeof SEVERITY>;

export type Issue = {
  code: IssueCode;
  severity: Severity;
  /** The prompt id, or the deck for deck-wide problems. */
  where: string;
  message: string;
};
