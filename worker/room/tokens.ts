/**
 * Guest tokens and device hashes. Nothing secret is stored: the server keeps only salted SHA-256
 * hashes, so a leaked database (or a log line) cannot be replayed as a login.
 */

const TOKEN_BYTES = 16; // 128 bits
const HASH_PREFIX = { TOKEN: "token", DEVICE: "device" } as const;

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** A fresh 128-bit secret, URL-safe (22 characters). */
export function generateToken(): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(TOKEN_BYTES)));
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Salted with the room's epoch so the same token or device never hashes the same in two rooms. */
export const hashToken = (epoch: string, token: string): Promise<string> => sha256Hex(`${HASH_PREFIX.TOKEN}:${epoch}:${token}`);
export const hashDevice = (epoch: string, deviceId: string): Promise<string> =>
  sha256Hex(`${HASH_PREFIX.DEVICE}:${epoch}:${deviceId}`);

/** Compares two strings without stopping at the first difference. */
export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

/** A random room epoch: changes whenever a code is reused, so old links and tokens never match a new room. */
export function generateEpoch(): string {
  return [...crypto.getRandomValues(new Uint8Array(8))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** A short, unguessable player id. */
export function generatePlayerId(): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(9)));
}
