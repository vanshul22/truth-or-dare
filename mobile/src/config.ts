/** The live game server, the same one the website uses. Override with EXPO_PUBLIC_REALTIME_URL for a local one. */
export const SERVER_URL = process.env.EXPO_PUBLIC_REALTIME_URL ?? "https://tod-realtime.truth-or-dare.workers.dev";

/** Invite links open the website, so friends can join without installing anything. */
export const SITE_URL = "https://truth-or-dare-nu-seven.vercel.app";
