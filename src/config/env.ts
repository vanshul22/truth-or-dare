import { z } from "zod";

/**
 * Public (browser-visible) configuration. There are no secrets in the web app.
 *
 * There is a single deployed environment (production). Rules:
 * - Outside production builds (`next dev`, tests) both values fall back to
 *   localhost so the app runs on a developer machine with zero setup.
 * - `next build` (NODE_ENV "production") must set both values explicitly, so a
 *   forgotten Vercel variable fails the build instead of silently pointing at
 *   localhost.
 */
const urlSchema = z.url({ protocol: /^https?$/ });

const LOCAL_DEFAULTS = {
  NEXT_PUBLIC_REALTIME_URL: "http://localhost:8787",
  NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
} as const;

export type PublicEnv = {
  realtimeUrl: string;
  siteUrl: string;
};

type RawEnv = Record<string, string | undefined>;

const blankToUndefined = (value: string | undefined) => (value && value.trim() !== "" ? value.trim() : undefined);

export function parseEnv(raw: RawEnv, nodeEnv: string | undefined): PublicEnv {
  const useDefaults = nodeEnv !== "production";
  const problems: string[] = [];

  const read = (key: keyof typeof LOCAL_DEFAULTS): string => {
    const value = blankToUndefined(raw[key]) ?? (useDefaults ? LOCAL_DEFAULTS[key] : undefined);
    if (value === undefined) {
      problems.push(`${key} is required (production builds have no default).`);
      return "";
    }
    if (!urlSchema.safeParse(value).success) {
      problems.push(`${key} must be a valid http(s) URL (got ${JSON.stringify(value)}).`);
    }
    return value.replace(/\/+$/, "");
  };

  const realtimeUrl = read("NEXT_PUBLIC_REALTIME_URL");
  const siteUrl = read("NEXT_PUBLIC_SITE_URL");

  if (problems.length > 0) {
    throw new Error(`Invalid environment configuration:\n- ${problems.join("\n- ")}`);
  }
  return { realtimeUrl, siteUrl };
}

// NEXT_PUBLIC_* values are inlined by Next.js at build time, so each one must
// be referenced statically (not through a dynamic key) for this to work.
export const publicEnv: PublicEnv = parseEnv(
  {
    NEXT_PUBLIC_REALTIME_URL: process.env.NEXT_PUBLIC_REALTIME_URL,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  },
  process.env.NODE_ENV,
);
