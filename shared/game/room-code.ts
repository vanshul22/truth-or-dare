import { randomInt, type Rng } from "./rng";

/** No 0/O, 1/I/L: codes are read aloud and typed on phones. 31 symbols x 6 places = ~887 million codes. */
export const ROOM_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const ROOM_CODE_LENGTH = 6;

const ROOM_CODE_PATTERN = new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`);

export function generateRoomCode(rng: Rng): string {
  let code = "";
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) code += ROOM_CODE_ALPHABET[randomInt(rng, ROOM_CODE_ALPHABET.length)];
  return code;
}

/** What a person typed, made comparable: trimmed, upper-case, inner spaces and dashes removed. */
export function normalizeRoomCode(input: string): string {
  return input.replace(/[\s-]/g, "").toUpperCase();
}

export const isValidRoomCode = (code: string): boolean => ROOM_CODE_PATTERN.test(code);
