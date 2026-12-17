import { isValidDeviceId } from "../../../shared/protocol/ids";
import { STORAGE_KEY } from "./constants";
import { removeKey, type KeyValueStorage } from "./storage";

const DEVICE_ID_BYTES = 16;

export type RandomBytes = (length: number) => Uint8Array;

/** URL-safe base64 with no padding: 16 bytes become 22 characters from `A-Za-z0-9_-`. */
function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

export const cryptoRandomBytes: RandomBytes = (length) => crypto.getRandomValues(new Uint8Array(length));

/**
 * The id that stands for this browser (plan §10, same-browser protection). It is random, not a
 * fingerprint, and is kept in localStorage. Without storage a fresh id is made each call, so callers
 * that need a stable one in that case should keep the result for the visit.
 */
export function getDeviceId(storage: KeyValueStorage | null, randomBytes: RandomBytes = cryptoRandomBytes): string {
  try {
    const stored = storage?.getItem(STORAGE_KEY.DEVICE);
    if (isValidDeviceId(stored)) return stored;
  } catch {
    // Fall through and make a new one.
  }
  const id = toBase64Url(randomBytes(DEVICE_ID_BYTES));
  try {
    storage?.setItem(STORAGE_KEY.DEVICE, id);
  } catch {
    // Storage is blocked or full: the id lasts for this visit only.
  }
  return id;
}

/** Forgets this browser's id (used by "leave and forget me" flows later). */
export function forgetDeviceId(storage: KeyValueStorage | null): void {
  removeKey(storage, STORAGE_KEY.DEVICE);
}
