import type { MetadataRoute } from "next";
import { publicEnv } from "@/config/env";
import { ROUTES } from "@/features/entry/constants";

export const dynamic = "force-static";

const PAGES = [
  { path: ROUTES.HOME, priority: 1 },
  { path: ROUTES.CREATE, priority: 0.9 },
  { path: ROUTES.RULES, priority: 0.7 },
  { path: ROUTES.PRIVACY, priority: 0.3 },
] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.map((page) => ({ url: `${publicEnv.siteUrl}${page.path}`, priority: page.priority }));
}
