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
    // Coverage gate for the pure game logic (the engine and the rules it is built on). Run: pnpm test:coverage
    coverage: {
      provider: "v8",
      include: ["worker/engine/**/*.ts", "shared/game/**/*.ts", "shared/protocol/**/*.ts", "shared/content/**/*.ts"],
      exclude: ["**/*.test.ts", "worker/engine/testkit.ts", "**/index.ts", "**/enums.ts", "**/command-types.ts", "**/routes.ts"],
      reporter: ["text-summary", "text"],
      thresholds: { lines: 90, statements: 90, functions: 90, branches: 85 },
    },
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
            // Tests never reach the real AI service: it needs a login and uses the day's allowance.
            remoteBindings: false,
            // Test-only overrides of the production vars in wrangler.jsonc (not an environment).
            miniflare: {
              bindings: { ALLOWED_ORIGINS: "http://localhost:3000", ENABLE_DEV_ROUTES: "true", BOT_AI_ENABLED: "false", ADMIN_TOKEN: "test-owner-token-0123456789-abcdefghij" },
            },
          }),
        ],
        test: {
          name: "worker",
          include: ["worker/**/*.test.ts"],
          // The engine is pure logic: its tests run in plain Node (see the "unit" project).
          exclude: ["worker/engine/**"],
          // Real rooms in workerd are slower on a busy CI machine; the default 5 s flaked once on a catalogue test.
          testTimeout: 20_000,
        },
      },
    ],
  },
});
