"use client";

import { createContext, useContext } from "react";

import type { PhotoUploadOutcome } from "./photoApi";

export type { PhotoUploadOutcome };

export type PhotoApi = {
  /** The host allows photos in this room. */
  enabled: boolean;
  /** Where to load a player's photo from, or null when there is none to show. */
  urlFor(player: { id: string; photoRev: number }): string | null;
  /** Shrinks and sends a photo for a player (the person themself, or a shared-screen seat they control). */
  upload(playerId: string, file: Blob): Promise<PhotoUploadOutcome>;
};

const NO_PHOTOS: PhotoApi = {
  enabled: false,
  urlFor: () => null,
  upload: async () => ({ ok: false, message: "Photos are not available." }),
};

export const PhotoContext = createContext<PhotoApi>(NO_PHOTOS);
export const usePhotos = (): PhotoApi => useContext(PhotoContext);
