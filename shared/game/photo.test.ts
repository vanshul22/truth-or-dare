import { describe, expect, it } from "vitest";
import { PHOTO_MAX_BYTES } from "./constants";
import { avatarAt, AVATARS } from "./avatars";
import { AVATAR_COUNT } from "./constants";
import { checkPhotoBytes, PHOTO_MIME, sniffImageMime } from "./photo";

const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const WEBP = [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50];

describe("sniffImageMime", () => {
  it("recognises JPEG, PNG and WebP by their first bytes", () => {
    expect(sniffImageMime(Uint8Array.from(JPEG))).toBe(PHOTO_MIME.JPEG);
    expect(sniffImageMime(Uint8Array.from(PNG))).toBe(PHOTO_MIME.PNG);
    expect(sniffImageMime(Uint8Array.from(WEBP))).toBe(PHOTO_MIME.WEBP);
  });
  it("rejects anything else, including scripts and SVG", () => {
    expect(sniffImageMime(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'></svg>"))).toBeNull();
    expect(sniffImageMime(new TextEncoder().encode("<script>alert(1)</script>"))).toBeNull();
    expect(sniffImageMime(new Uint8Array())).toBeNull();
  });
});

describe("checkPhotoBytes", () => {
  it("accepts a small image", () => {
    expect(checkPhotoBytes(Uint8Array.from(JPEG))).toEqual({ ok: true, mime: PHOTO_MIME.JPEG });
  });
  it("rejects empty, oversized and non-image data", () => {
    expect(checkPhotoBytes(new Uint8Array()).ok).toBe(false);
    expect(checkPhotoBytes(new Uint8Array(PHOTO_MAX_BYTES + 1).fill(0xff)).ok).toBe(false);
    expect(checkPhotoBytes(new TextEncoder().encode("hello world")).ok).toBe(false);
  });
});

describe("avatars", () => {
  it("has exactly AVATAR_COUNT unique entries", () => {
    expect(AVATARS).toHaveLength(AVATAR_COUNT);
    expect(new Set(AVATARS.map((avatar) => avatar.name)).size).toBe(AVATAR_COUNT);
    expect(new Set(AVATARS.map((avatar) => avatar.glyph)).size).toBe(AVATAR_COUNT);
  });
  it("wraps bad indexes instead of showing nothing", () => {
    expect(avatarAt(AVATAR_COUNT)).toBe(AVATARS[0]);
    expect(avatarAt(-1)).toBe(AVATARS[AVATAR_COUNT - 1]);
    expect(avatarAt(Number.NaN)).toBe(AVATARS[0]);
  });
});
