import type { ErrorCode, ProtocolError } from "@shared/protocol/errors";

/** Thrown inside the engine to reject an input; the reducer turns it into a failed result with the state untouched. */
export class Rejection extends Error {
  readonly error: ProtocolError;

  constructor(code: ErrorCode, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = Rejection.name;
    this.error = details === undefined ? { code, message } : { code, message, details };
  }
}

export function reject(code: ErrorCode, message: string, details?: Record<string, unknown>): never {
  throw new Rejection(code, message, details);
}
