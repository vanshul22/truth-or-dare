import { describe, expect, it } from "vitest";
import { DECK_IDS, ROOM_MODE, SPINNER } from "../../shared/game/enums";
import { DECK_ICON, ICON, ICON_SIZE, MODE_ICON, SPINNER_ICON } from "./icons";

const isRenderable = (icon: unknown) => typeof icon === "function" || (typeof icon === "object" && icon !== null);

describe("icon map", () => {
  it("resolves every named icon to a component, so a renamed Lucide export fails here", () => {
    for (const [name, icon] of Object.entries(ICON)) expect(isRenderable(icon), name).toBe(true);
  });

  it("has an icon for every deck and every spinner", () => {
    for (const deck of DECK_IDS) expect(isRenderable(DECK_ICON[deck]), deck).toBe(true);
    for (const spinner of Object.values(SPINNER)) expect(isRenderable(SPINNER_ICON[spinner]), spinner).toBe(true);
  });

  it("has an icon for every room mode", () => {
    for (const mode of Object.values(ROOM_MODE)) expect(isRenderable(MODE_ICON[mode]), mode).toBe(true);
  });

  it("never uses one icon for both truth and dare", () => {
    expect(ICON.TRUTH).not.toBe(ICON.DARE);
  });

  it("offers the four standard sizes in ascending order", () => {
    expect(Object.values(ICON_SIZE)).toEqual([16, 20, 24, 32]);
  });
});
