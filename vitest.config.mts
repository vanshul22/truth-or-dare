import path from "node:path";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

const alias = {
  "@shared": path.resolve(import.meta.dirname, "shared"),
  "@": path.resolve(import.meta.dirname, "src"),
};

/**
 * Two projects:
 * - "unit": plain Node (shared/, src/) for pure logic.
 * - "worker": runs inside the Workers runtime (miniflare/workerd) so Durable
 *   Objects, hibernation and WebSockets behave like production.
 */
export default defineConfig({
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: "unit",
          environment: "node",
          include: ["shared/**/*.test.ts", "src/**/*.test.ts", "worker/engine/**/*.test.ts"],
        },
      },
      {
        resolve: { alias },
        plugins: [
          cloudflareTest({
            wrangler: { configPath: "./worker/wrangler.jsonc" },
            // Test-only overrides of the production vars in wrangler.jsonc (not an environment).
            miniflare: {
              bindings: { ALLOWED_ORIGINS: "http://localhost:3000", ENABLE_DEV_ROUTES: "true" },
            },
          }),
        ],
        test: {
          name: "worker",
          include: ["worker/**/*.test.ts"],
          // The engine is pure logic: its tests run in plain Node (see the "unit" project).
          exclude: ["worker/engine/**"],
        },
      },
    ],
  },
});
