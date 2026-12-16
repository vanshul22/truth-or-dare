import type { CloseCode } from "@shared/protocol/errors";
import { EFFECT_TYPE } from "./enums";
import type { NoticeCode, NoticeParams, Run } from "./types";

/** Queues a notice for the caller to broadcast. */
export function pushNotice(run: Run, code: NoticeCode, params?: NoticeParams): void {
  run.effects.push(params === undefined ? { type: EFFECT_TYPE.NOTICE, code } : { type: EFFECT_TYPE.NOTICE, code, params });
}

/** Asks the caller to close a player's socket. */
export function pushDisconnect(run: Run, playerId: string, closeCode: CloseCode): void {
  run.effects.push({ type: EFFECT_TYPE.DISCONNECT, playerId, closeCode });
}
