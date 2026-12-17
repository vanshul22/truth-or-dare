import type { MetadataRoute } from "next";
import { publicEnv } from "@/config/env";
import { ROUTES } from "@/features/entry/constants";

export const dynamic = "force-static";

/** Game rooms, invite links and the technical pages are not for search engines. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: [ROUTES.ROOM, ROUTES.JOIN, ROUTES.STATUS, ROUTES.DESIGN] },
    sitemap: `${publicEnv.siteUrl}/sitemap.xml`,
  };
}
