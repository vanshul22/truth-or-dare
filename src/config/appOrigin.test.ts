import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { APP_ORIGIN } from "../../shared/protocol/routes";

describe("the phone app", () => {
  it("is on the production server's allow-list", () => {
    const list = /"ALLOWED_ORIGINS":\s*"([^"]+)"/.exec(readFileSync("worker/wrangler.jsonc", "utf8"))?.[1] ?? "";
    expect(list.split(",")).toContain(APP_ORIGIN);
  });
});
