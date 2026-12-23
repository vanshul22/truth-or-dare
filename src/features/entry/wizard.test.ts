import { describe, expect, it } from "vitest";
import { DECK_ID, ROOM_MODE } from "../../../shared/game/enums";
import { defaultSettings } from "../../../shared/game/settings-options";
import { isDeckAllowed } from "../../../shared/game/decks";
import { createRoomRequestSchema } from "../../../shared/protocol/rooms";
import { buildCreateRequest, deckLocked, firstIncompleteStep, initialWizardState, nicknameProblem, selectDeck, setAdult, stepProblem, updateSettings, WIZARD_STEP, type WizardState, OPEN_AGE_REQUIRED_MESSAGE, setMode, setOpen } from "./wizard";

const DEVICE = "device-id-0123456789ab";
const fresh = (overrides: Partial<WizardState> = {}): WizardState => ({
  ...initialWizardState({ lastNickname: "Riya", rememberSetup: true, saved: null }),
  ...overrides,
});

describe("wizard start", () => {
  it("pre-fills the last nickname and starts as an all-ages remote room", () => {
    const state = fresh();
    expect(state.nickname).toBe("Riya");
    expect(state.isAdult).toBe(false);
    expect(state.ageAttested).toBe(false);
    expect(state.mode).toBe(ROOM_MODE.REMOTE);
  });

  it("uses a saved setup only when asked to", () => {
    const saved = { mode: ROOM_MODE.LOCAL, settings: { ...defaultSettings(DECK_ID.GROUP_BOLD), maxPlayers: 12 } };
    expect(initialWizardState({ lastNickname: "", rememberSetup: true, saved }).settings.maxPlayers).toBe(12);
    expect(initialWizardState({ lastNickname: "", rememberSetup: true, saved }).mode).toBe(ROOM_MODE.LOCAL);
    expect(initialWizardState({ lastNickname: "", rememberSetup: false, saved }).settings).toEqual(defaultSettings());
  });

  it("never starts 18+ and swaps a saved adult-only deck for an all-ages one", () => {
    const saved = { mode: ROOM_MODE.REMOTE, settings: defaultSettings(DECK_ID.COUPLES_BOLD) };
    const state = initialWizardState({ lastNickname: "", rememberSetup: true, saved });
    expect(state.isAdult).toBe(false);
    expect(isDeckAllowed(state.settings.deck, false)).toBe(true);
  });
});

describe("18+ rooms and decks", () => {
  it("locks the adult-only deck in an all-ages room and unlocks it in an 18+ room", () => {
    expect(deckLocked({ isAdult: false }, DECK_ID.COUPLES_BOLD)).toBe(true);
    expect(deckLocked({ isAdult: true }, DECK_ID.COUPLES_BOLD)).toBe(false);
    expect(deckLocked({ isAdult: false }, DECK_ID.FRIENDS_BOLD)).toBe(false);
  });

  it("ignores picking a locked deck", () => {
    const state = fresh();
    expect(selectDeck(state, DECK_ID.COUPLES_BOLD)).toBe(state);
  });

  it("picks an unlocked deck and resets its difficulty levels", () => {
    const state = selectDeck(fresh({ isAdult: true }), DECK_ID.COUPLES_BOLD);
    expect(state.settings.deck).toBe(DECK_ID.COUPLES_BOLD);
    expect(state.settings.difficulties).toEqual(["medium", "hard", "extreme", "extra-extreme"]);
  });

  it("turning 18+ off withdraws the confirmation and drops the adult-only deck", () => {
    const adult = selectDeck(fresh({ isAdult: true, ageAttested: true }), DECK_ID.COUPLES_BOLD);
    const off = setAdult(adult, false);
    expect(off.isAdult).toBe(false);
    expect(off.ageAttested).toBe(false);
    expect(isDeckAllowed(off.settings.deck, false)).toBe(true);
  });

  it("turning 18+ on keeps the deck and does not confirm anything by itself", () => {
    const on = setAdult(fresh(), true);
    expect(on.isAdult).toBe(true);
    expect(on.ageAttested).toBe(false);
  });
});

describe("step checks", () => {
  it("an 18+ room needs the host's confirmation", () => {
    expect(stepProblem(fresh({ isAdult: true }), WIZARD_STEP.AUDIENCE)).not.toBeNull();
    expect(stepProblem(fresh({ isAdult: true, ageAttested: true }), WIZARD_STEP.AUDIENCE)).toBeNull();
    expect(stepProblem(fresh(), WIZARD_STEP.AUDIENCE)).toBeNull();
  });

  it("checks the nickname", () => {
    expect(nicknameProblem("Ri")).toBeNull();
    expect(nicknameProblem("R")).not.toBeNull();
    expect(nicknameProblem("   ")).not.toBeNull();
    expect(nicknameProblem("x".repeat(21))).not.toBeNull();
    expect(nicknameProblem("‮evil")).not.toBeNull();
    expect(nicknameProblem("🙂🙂")).toBeNull();
    expect(stepProblem(fresh({ nickname: "" }), WIZARD_STEP.NICKNAME)).not.toBeNull();
  });

  it("finds the first incomplete step", () => {
    expect(firstIncompleteStep(fresh())).toBeNull();
    expect(firstIncompleteStep(fresh({ nickname: "" }))).toBe(WIZARD_STEP.NICKNAME);
    expect(firstIncompleteStep(fresh({ isAdult: true, nickname: "" }))).toBe(WIZARD_STEP.AUDIENCE);
  });
});

describe("the create request", () => {
  it("passes the server's own schema", () => {
    const request = buildCreateRequest(fresh(), DEVICE);
    expect(createRoomRequestSchema.safeParse(request).success).toBe(true);
  });

  it("for an 18+ room carries the host's confirmation, and passes the schema", () => {
    const state = selectDeck(fresh({ isAdult: true, ageAttested: true }), DECK_ID.COUPLES_BOLD);
    const request = buildCreateRequest(state, DEVICE);
    expect(request.isAdult).toBe(true);
    expect(request.ageAttested).toBe(true);
    expect(createRoomRequestSchema.safeParse(request).success).toBe(true);
  });

  it("never sends a confirmation for an all-ages room", () => {
    expect(buildCreateRequest(fresh({ ageAttested: true }), DEVICE).ageAttested).toBe(false);
  });

  it("sends the cleaned-up nickname", () => {
    expect(buildCreateRequest(fresh({ nickname: "  Riya   K  " }), DEVICE).nickname).toBe("Riya K");
  });

  it("refuses to build an incomplete request", () => {
    expect(() => buildCreateRequest(fresh({ nickname: "" }), DEVICE)).toThrow();
    expect(() => buildCreateRequest(fresh({ isAdult: true }), DEVICE)).toThrow();
  });

  it("carries the chosen settings", () => {
    const state = updateSettings(fresh(), { maxPlayers: 5, skipsPerGame: 0 });
    const request = buildCreateRequest(state, DEVICE);
    expect(request.settings?.maxPlayers).toBe(5);
    expect(request.settings?.skipsPerGame).toBe(0);
    expect(createRoomRequestSchema.safeParse(request).success).toBe(true);
  });
});

describe("opening a room to strangers", () => {
  const remote = () => ({ ...initialWizardState({ lastNickname: "Riya", rememberSetup: false, saved: null }), mode: ROOM_MODE.REMOTE });

  it("needs the host to confirm they are an adult", () => {
    const open = setOpen(remote(), true);
    expect(stepProblem(open, WIZARD_STEP.MODE)).toBe(OPEN_AGE_REQUIRED_MESSAGE);
    expect(buildCreateRequest({ ...open, ageAttested: true }, "device-1234567890abcd")).toMatchObject({ isPublic: true, isAdult: false, ageAttested: true });
  });

  it("is never an 18+ room, and each choice asks for its own confirmation", () => {
    const adult = { ...setAdult(remote(), true), ageAttested: true };
    expect(setOpen(adult, true)).toMatchObject({ isAdult: false, isPublic: true, ageAttested: false });
    expect(setAdult({ ...setOpen(remote(), true), ageAttested: true }, true)).toMatchObject({ isAdult: true, isPublic: false, ageAttested: false });
  });

  it("closes again when the room is no longer remote", () => {
    expect(setMode(setOpen(remote(), true), ROOM_MODE.LOCAL)).toMatchObject({ isPublic: false, ageAttested: false });
  });

  it("never sends photos, even from a saved setup", () => {
    const open = { ...setOpen(remote(), true), ageAttested: true };
    const request = buildCreateRequest(updateSettings(open, { allowPhotos: true }), "device-1234567890abcd");
    expect(request.settings).toMatchObject({ allowPhotos: false });
  });
});
