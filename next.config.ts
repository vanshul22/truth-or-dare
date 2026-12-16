import type { NextConfig } from "next";

/**
 * Fully static export (ADR-011): the site is plain HTML/JS/CSS served by the
 * Vercel CDN, so it uses no Vercel Functions, middleware, image optimization
 * or Analytics. The Hobby quota is shared with other projects, so we keep our
 * footprint to CDN requests and transfer only.
 */
const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  reactStrictMode: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
