import { PHOTO_MAX_BYTES } from "./constants";

/** What an uploaded photo may be. The browser shrinks it first; the server checks the bytes again. */
export const PHOTO_MIME = { JPEG: "image/jpeg", WEBP: "image/webp", PNG: "image/png" } as const;
export type PhotoMime = (typeof PHOTO_MIME)[keyof typeof PHOTO_MIME];

export const PHOTO_MIME_LIST: readonly string[] = Object.values(PHOTO_MIME);

/** The image type of a byte array judged by its first bytes, or null if it is not a supported image. */
export function sniffImageMime(bytes: Uint8Array): PhotoMime | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return PHOTO_MIME.JPEG;
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return PHOTO_MIME.PNG;
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return PHOTO_MIME.WEBP;
  }
  return null;
}

export type PhotoCheck = { ok: true; mime: PhotoMime } | { ok: false; reason: string };

/** Size and type check for an uploaded photo. */
export function checkPhotoBytes(bytes: Uint8Array): PhotoCheck {
  if (bytes.length === 0) return { ok: false, reason: "The photo is empty." };
  if (bytes.length > PHOTO_MAX_BYTES) return { ok: false, reason: "The photo is too large." };
  const mime = sniffImageMime(bytes);
  return mime === null ? { ok: false, reason: "The photo must be a JPEG, PNG or WebP image." } : { ok: true, mime };
}
