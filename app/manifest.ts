import type { MetadataRoute } from "next";
import { ROUTES } from "@/features/entry/constants";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Truth or Dare",
    short_name: "Truth or Dare",
    description: "A free, real-time multiplayer Truth or Dare party game.",
    start_url: ROUTES.HOME,
    display: "standalone",
    background_color: "#0b0b14",
    theme_color: "#7c3aed",
    icons: [{ src: "/favicon.ico", sizes: "48x48", type: "image/x-icon" }],
  };
}
