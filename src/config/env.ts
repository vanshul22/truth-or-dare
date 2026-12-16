import { z } from "zod";

/**
 * Public (browser-visible) configuration. There are no secrets in the web app.
 *
 * Rules:
 * - In local development every value has a safe default.
 * - In any other environment (including `next build`, where NODE_ENV is
 *   "production") every value must be set explicitly, so a forgotten Vercel
 *   variable fails the build instead of silently pointing at localhost.
 */
const appEnvSchema = z.enum(["local", "staging", "production"]);

const urlSchema = z.url({ protocol: /^https?$/ });

const LOCAL_DEFAULTS = {
  NEXT_PUBLIC_REALTIME_URL: "http://localhost:8787",
  NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
} as const;

export type PublicEnv = {
  appEnv: z.infer<typeof appEnvSchema>;
  realtimeUrl: string;
  siteUrl: string;
};

type RawEnv = Record<string, string | undefined>;

const blankToUndefined = (value: string | undefined) => (value && value.trim() !== "" ? value.trim() : undefined);

export function parseEnv(raw: RawEnv, nodeEnv: string | undefined): PublicEnv {
  const rawAppEnv = blankToUndefined(raw.NEXT_PUBLIC_APP_ENV) ?? (nodeEnv === "production" ? undefined : "local");
  const appEnv = appEnvSchema.safeParse(rawAppEnv);
  if (!appEnv.success) {
    throw new Error(
      `Invalid NEXT_PUBLIC_APP_ENV (${JSON.stringify(rawAppEnv)}). Expected one of: local, staging, production.`,
    );
  }

  const useDefaults = appEnv.data === "local";
  const problems: string[] = [];

  const read = (key: keyof typeof LOCAL_DEFAULTS): string => {
    const value = blankToUndefined(raw[key]) ?? (useDefaults ? LOCAL_DEFAULTS[key] : undefined);
    if (value === undefined) {
      problems.push(`${key} is required when NEXT_PUBLIC_APP_ENV is "${appEnv.data}".`);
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
  return { appEnv: appEnv.data, realtimeUrl, siteUrl };
}

// NEXT_PUBLIC_* values are inlined by Next.js at build time, so each one must
// be referenced statically (not through a dynamic key) for this to work.
export const publicEnv: PublicEnv = parseEnv(
  {
    NEXT_PUBLIC_APP_ENV: process.env.NEXT_PUBLIC_APP_ENV,
    NEXT_PUBLIC_REALTIME_URL: process.env.NEXT_PUBLIC_REALTIME_URL,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  },
  process.env.NODE_ENV,
);
