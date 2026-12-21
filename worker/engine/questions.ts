import { isBlockedPlayerText } from "@shared/content/chat-filter";
import { cleanChatText } from "@shared/game/chat";
import { CUSTOM_QUESTION_MAX, cleanQuestionText, missingTypes, QUESTION_REFUSAL, type QuestionRefusal } from "@shared/game/custom-questions";
import { QUESTION_SOURCE } from "@shared/game/enums";
import type { COMMAND_TYPE, CommandOf } from "@shared/protocol/commands";
import { ERROR_CODE, ERROR_DETAIL } from "@shared/protocol/errors";
import { reject } from "./errors";
import { isHost } from "./state";
import type { Player, Run } from "./types";

/**
 * The host's own questions. They are kept on the room state (so a restart of the room's server does not lose them)
 * and go away with the room. Nothing here writes to a log or to any store outside the room.
 */

function refuse(reason: QuestionRefusal): never {
  return reject(ERROR_CODE.QUESTION_REFUSED, "That question was not added.", { [ERROR_DETAIL.REASON]: reason });
}

const sameText = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase();

export function handleQuestionAdd(run: Run, actor: Player, command: CommandOf<typeof COMMAND_TYPE.QUESTION_ADD>): void {
  const { state, ctx } = run;
  if (!isHost(state, actor.id)) reject(ERROR_CODE.NOT_HOST, "Only the host can add questions.");
  const cleaned = cleanQuestionText(command.text);
  if (!cleaned.ok) return refuse(cleaned.reason);
  // The same rules as chat: no links, nothing from the blocked list.
  if (!cleanChatText(cleaned.text).ok || isBlockedPlayerText(cleaned.text)) return refuse(QUESTION_REFUSAL.BLOCKED);
  // Adding the same question twice changes nothing.
  if (state.customQuestions.some((question) => question.type === command.kind && sameText(question.text, cleaned.text))) return;
  if (state.customQuestions.length >= CUSTOM_QUESTION_MAX) return refuse(QUESTION_REFUSAL.TOO_MANY);
  state.customQuestions.push({ id: `c-${ctx.newId()}`, type: command.kind, text: cleaned.text });
}

export function handleQuestionRemove(run: Run, actor: Player, command: CommandOf<typeof COMMAND_TYPE.QUESTION_REMOVE>): void {
  const { state } = run;
  if (!isHost(state, actor.id)) reject(ERROR_CODE.NOT_HOST, "Only the host can remove questions.");
  state.customQuestions = state.customQuestions.filter((question) => question.id !== command.questionId);
  state.usedPrompts = state.usedPrompts.filter((id) => id !== command.questionId);
}

/** Refuses to go on with "Our own questions" while the list lacks a truth or dare the room needs. */
export function requireCustomQuestionsReady(run: Run): void {
  const { state } = run;
  if (state.settings.questionSource !== QUESTION_SOURCE.CUSTOM) return;
  const missing = missingTypes(state.customQuestions, state.settings.promptTypes);
  if (missing.length > 0) {
    reject(ERROR_CODE.CUSTOM_QUESTIONS_MISSING, "The list needs more questions.", { [ERROR_DETAIL.REASON]: missing.join(",") });
  }
}
