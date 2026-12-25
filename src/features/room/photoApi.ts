import { roomPhotoPath } from "../../../shared/protocol/routes";

/** Result of sending a photo to the room. Kept here, away from React, so the phone app can use the controller. */
export type PhotoUploadOutcome = { ok: true } | { ok: false; message: string };

/** A shrunk picture: a browser's Blob, or the raw bytes the phone app makes, with their type. */
export type PhotoData = Blob | { type: string; bytes: Uint8Array<ArrayBuffer> };

/** Where a player's photo lives. The version in the query changes with every new photo, so browsers can cache each one for good. */
export const photoUrl = (baseUrl: string, code: string, playerId: string, rev: number): string =>
  `${baseUrl}${roomPhotoPath(code, playerId)}?v=${rev}`;

const HEADER = { AUTHORIZATION: "Authorization", PLAYER_ID: "X-Player-Id", CONTENT_TYPE: "Content-Type" } as const;
const METHOD_PUT = "PUT";
const FALLBACK_MESSAGE = "The photo could not be sent. Please try again.";

export type PutPhotoInput = {
  baseUrl: string;
  code: string;
  /** The device doing the upload, with its guest token. */
  actorId: string;
  token: string;
  /** Whose photo this is (the actor, or a shared-screen seat the actor controls). */
  playerId: string;
  blob: PhotoData;
  fetcher?: typeof fetch;
};

/** Sends one thumbnail. Never throws: a failure comes back as a message fit to show. */
export async function putPhoto(input: PutPhotoInput): Promise<{ ok: true; rev: number } | { ok: false; message: string }> {
  const { baseUrl, code, actorId, token, playerId, blob, fetcher = fetch } = input;
  try {
    const response = await fetcher(`${baseUrl}${roomPhotoPath(code, playerId)}`, {
      method: METHOD_PUT,
      headers: { [HEADER.AUTHORIZATION]: `Bearer ${token}`, [HEADER.PLAYER_ID]: actorId, [HEADER.CONTENT_TYPE]: blob.type },
      body: "bytes" in blob && blob.bytes instanceof Uint8Array ? blob.bytes : (blob as Blob),
    });
    const body = (await response.json().catch(() => null)) as { rev?: number; error?: { message?: string } } | null;
    if (response.ok && typeof body?.rev === "number") return { ok: true, rev: body.rev };
    return { ok: false, message: body?.error?.message ?? FALLBACK_MESSAGE };
  } catch {
    return { ok: false, message: FALLBACK_MESSAGE };
  }
}
