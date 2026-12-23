"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AgeAttestation, ATTESTATION_ROLE } from "@/components/AgeAttestation";
import { Button, BUTTON_VARIANT } from "@/components/ui/Button";
import { AdultBadge } from "@/components/ui/Chips";
import { Segmented, Slider, Toggle } from "@/components/ui/Controls";
import { TextField } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { InfoTip } from "@/components/ui/InfoTip";
import { ICON, MODE_ICON, SPINNER_ICON } from "@/icons/icons";
import { getPrefsStore, usePrefs } from "@/prefs/usePrefs";
import { useIsClient } from "@/hooks/useIsClient";
import { publicEnv } from "@/config/env";
import { DECKS } from "../../../shared/game/decks";
import { HARD_MAX_PLAYERS, MIN_PLAYERS, NICKNAME_MAX_LENGTH } from "../../../shared/game/constants";
import { DIFFICULTY, PROMPT_TYPE_RULE, ROOM_MODE, SKIP_UNLIMITED, SPINNER, type DeckId, type Difficulty, type PromptTypeRule, type RoomMode, type Spinner } from "../../../shared/game/enums";
import { ERROR_CODE } from "../../../shared/protocol/errors";
import { limitsForTurns, PASS_CHOICES, RESPIN_CHOICES, SKIP_CHOICES, TURN_LIMIT_CHOICES } from "../../../shared/game/settings-options";
import { API_FAILURE, createRoomsApi, describeFailure, type ApiFailure } from "./api";
import { currentDeviceId, localStore, rememberSeat } from "./browser";
import { roomHref } from "./constants";
import { useAdultAccess } from "./adultAccess";
import { SETTING_INFO } from "../room/settingInfo";
import { DeckPicker } from "./DeckPicker";
import { MODE_COPY } from "./copy";
import { useLinkedDeck } from "./linkedDeck";
import { loadSavedSetup, saveSetup } from "./setup";
import { StepIndicator } from "./StepIndicator";
import {
  buildCreateRequest,
  initialWizardState,
  SELECTABLE_MODES,
  selectDeck,
  setAdult,
  setMode,
  setOpen,
  stepProblem,
  updateSettings,
  WIZARD_STEP,
  wizardSteps,
  type WizardState,
  type WizardStep,
} from "./wizard";

const STEP_TITLE: Record<WizardStep, string> = {
  [WIZARD_STEP.MODE]: "How are you playing?",
  [WIZARD_STEP.AUDIENCE]: "Who is this room for?",
  [WIZARD_STEP.NICKNAME]: "What should we call you?",
  [WIZARD_STEP.DECK]: "Pick a deck",
  [WIZARD_STEP.SETTINGS]: "Set the rules",
};

const STEP_HELP: Record<WizardStep, string> = {
  [WIZARD_STEP.MODE]: "You can't change this once the room exists.",
  [WIZARD_STEP.AUDIENCE]: "This is also fixed for the life of the room.",
  [WIZARD_STEP.NICKNAME]: "No account needed. This is the name other players will see.",
  [WIZARD_STEP.DECK]: "You can switch decks between turns in the lobby too.",
  [WIZARD_STEP.SETTINGS]: "Everything here can be changed again in the lobby.",
};

const WHO_CAN_JOIN = { INVITED: "invited", ANYONE: "anyone" } as const;
const WHO_OPTIONS = [
  { value: WHO_CAN_JOIN.INVITED, label: "Only people I invite" },
  { value: WHO_CAN_JOIN.ANYONE, label: "Anyone (list my room)" },
];

const PROMPT_TYPE_OPTIONS = [
  { value: PROMPT_TYPE_RULE.BOTH, label: "Truth or dare" },
  { value: PROMPT_TYPE_RULE.TRUTH, label: "Truth only" },
  { value: PROMPT_TYPE_RULE.DARE, label: "Dare only" },
] as const;

const SPINNER_OPTIONS = [
  { value: SPINNER.BOTTLE, label: "Bottle", icon: <Icon icon={SPINNER_ICON.bottle} /> },
  { value: SPINNER.PEN, label: "Pen", icon: <Icon icon={SPINNER_ICON.pen} /> },
  { value: SPINNER.WHEEL, label: "Wheel", icon: <Icon icon={SPINNER_ICON.wheel} /> },
  { value: SPINNER.ARROW, label: "Arrow", icon: <Icon icon={SPINNER_ICON.arrow} /> },
  { value: SPINNER.ROCKET, label: "Rocket", icon: <Icon icon={SPINNER_ICON.rocket} /> },
  { value: SPINNER.MIC, label: "Mic", icon: <Icon icon={SPINNER_ICON.mic} /> },
  { value: SPINNER.SPOON, label: "Spoon", icon: <Icon icon={SPINNER_ICON.spoon} /> },
] as const;

const TURN_LIMIT_OPTIONS = TURN_LIMIT_CHOICES.map((value) => ({ value: String(value), label: String(value) }));
const PASS_OPTIONS = PASS_CHOICES.map((value) => ({ value: String(value), label: String(value) }));
const SKIP_OPTIONS = SKIP_CHOICES.map((value) => ({ value: String(value), label: value === SKIP_UNLIMITED ? "No limit" : String(value) }));
const RESPIN_OPTIONS = RESPIN_CHOICES.map((value) => ({ value: String(value), label: String(value) }));

const LEVEL_LABEL: Record<Difficulty, string> = {
  [DIFFICULTY.EASY]: "Easy",
  [DIFFICULTY.MEDIUM]: "Medium",
  [DIFFICULTY.HARD]: "Hard",
  [DIFFICULTY.EXTREME]: "Extreme",
  [DIFFICULTY.EXTRA_EXTREME]: "Extra extreme",
};

type Start = { lastNickname: string; rememberSetup: boolean; saved: ReturnType<typeof loadSavedSetup> };
const BLANK_START: Start = { lastNickname: "", rememberSetup: false, saved: null };

/** What this browser remembers: the last nickname and, if allowed, the last game setup. */
function readStoredStart(): Start {
  const prefs = getPrefsStore().getState();
  return { lastNickname: prefs.lastNickname, rememberSetup: prefs.rememberSetup, saved: loadSavedSetup(localStore()) };
}

function ChoiceCard({ checked, onChange, name, value, icon, title, body }: { checked: boolean; onChange: () => void; name: string; value: string; icon: ReactNode; title: string; body: string }) {
  return (
    <label className="card motion-lift flex cursor-pointer items-start gap-4 p-4 transition-transform has-checked:ring-4 has-checked:ring-primary has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-primary">
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} className="sr-only" />
      <span className="mt-0.5 rounded-control bg-primary p-2.5 text-on-primary">{icon}</span>
      <span className="grid gap-1">
        <span className="font-display text-lg font-bold">{title}</span>
        <span className="text-muted">{body}</span>
      </span>
    </label>
  );
}

function LevelPicker({ levels, selected, onChange }: { levels: readonly Difficulty[]; selected: readonly Difficulty[]; onChange: (levels: Difficulty[]) => void }) {
  return (
    <fieldset className="relative" aria-label="Difficulty levels (pick at least one)">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-muted">Difficulty levels (pick at least one)</span>
        <InfoTip label="Difficulty levels" text={SETTING_INFO.difficulties} />
      </div>
      <div className="flex flex-wrap gap-2">
        {levels.map((level) => {
          const on = selected.includes(level);
          const onlyOne = on && selected.length === 1;
          return (
            <label
              key={level}
              className={`btn motion-lift inline-flex min-h-11 items-center gap-2 border border-border bg-surface px-4 text-sm font-semibold has-checked:border-primary has-checked:bg-primary has-checked:text-on-primary has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary ${onlyOne ? "cursor-not-allowed" : "cursor-pointer"}`}
            >
              <input
                type="checkbox"
                checked={on}
                disabled={onlyOne}
                onChange={() => onChange(levels.filter((candidate) => (candidate === level ? !on : selected.includes(candidate))))}
                className="sr-only"
              />
              {LEVEL_LABEL[level]}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function Summary({ state }: { state: WizardState }) {
  const deck = DECKS[state.settings.deck];
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-control bg-surface px-4 py-3 text-sm" aria-label="Summary of your choices">
      <strong>{MODE_COPY[state.mode].title}</strong>
      <span aria-hidden="true">·</span>
      <span>{deck.label}</span>
      <span aria-hidden="true">·</span>
      <span>{state.nickname.trim() || "no nickname yet"}</span>
      {state.isAdult ? <AdultBadge /> : null}
    </p>
  );
}

/** Enter on these already means something: press the button, follow the link, or type. Radios and checkboxes do not count. */
const OWN_ENTER = 'button, a, textarea, select, summary, dialog, input:not([type="radio"], [type="checkbox"])';
const ENTER_KEY = "Enter";

function WizardBody({ useStored, adultAccess, linkedDeck }: { useStored: boolean; adultAccess: boolean; linkedDeck: DeckId | null }) {
  const steps = wizardSteps(adultAccess);
  const router = useRouter();
  const { prefs, setPrefs } = usePrefs();
  const [state, setState] = useState<WizardState>(() => {
    const start = initialWizardState(useStored ? readStoredStart() : BLANK_START);
    // A deck tapped on the home page wins over the remembered one.
    return linkedDeck ? selectDeck(start, linkedDeck) : start;
  });
  const [step, setStep] = useState<WizardStep>(WIZARD_STEP.MODE);
  const [attempted, setAttempted] = useState<ReadonlySet<WizardStep>>(new Set());
  const [creating, setCreating] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const firstRender = useRef(true);
  const radioName = "wizard-mode";

  useEffect(() => {
    // Move keyboard and screen-reader focus to the new step's heading, but not on the very first render.
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    heading.current?.focus();
  }, [step]);

  const index = steps.indexOf(step);
  const isLast = index === steps.length - 1;
  const problem = stepProblem(state, step);
  const shownProblem = attempted.has(step) ? problem : null;

  useEffect(() => {
    // Enter moves on, wherever the focus is. Not on the last step: creating a room should take a deliberate press.
    if (isLast) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== ENTER_KEY || event.repeat || event.defaultPrevented) return;
      if (event.target instanceof Element && event.target.closest(OWN_ENTER)) return;
      event.preventDefault();
      form.current?.requestSubmit();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isLast]);

  function goTo(next: WizardStep) {
    setFailure(null);
    setStep(next);
  }

  function markAttempted(target: WizardStep) {
    setAttempted((previous) => new Set(previous).add(target));
  }

  function onNext() {
    if (problem) return markAttempted(step);
    const next = steps[index + 1];
    if (next) goTo(next);
  }

  async function onCreate() {
    if (creating) return;
    const blocked = steps.find((candidate) => stepProblem(state, candidate) !== null);
    if (blocked) {
      markAttempted(blocked);
      return goTo(blocked);
    }
    setCreating(true);
    setFailure(null);
    const api = createRoomsApi(publicEnv.realtimeUrl);
    const result = await api.createRoom(buildCreateRequest(state, currentDeviceId()));
    if (result.ok) {
      const { code, playerId, token, epoch } = result.data;
      rememberSeat({ code, playerId, token, epoch, isHost: true });
      if (prefs.rememberSetup) saveSetup(localStore(), { mode: state.mode, settings: state.settings });
      setPrefs({ lastNickname: state.nickname.trim().slice(0, NICKNAME_MAX_LENGTH) });
      router.push(roomHref(code));
      return; // leave `creating` on: the page is about to change
    }
    setCreating(false);
    setFailure(result.failure);
    if (result.failure.kind === API_FAILURE.SERVER) {
      if (result.failure.code === ERROR_CODE.AGE_ATTESTATION_REQUIRED && adultAccess) goTo(WIZARD_STEP.AUDIENCE);
      if (result.failure.code === ERROR_CODE.NICKNAME_INVALID) goTo(WIZARD_STEP.NICKNAME);
    }
  }

  const { settings } = state;
  const deckLevels = DECKS[settings.deck].difficulties;
  const seatsLabel = state.mode === ROOM_MODE.LOCAL ? "Seats" : "Players";

  return (
    <form
      ref={form}
      onSubmit={(event) => {
        event.preventDefault();
        if (isLast) void onCreate();
        else onNext();
      }}
      noValidate
      className="mx-auto grid w-full max-w-2xl gap-5"
    >
      <StepIndicator current={step} steps={steps} />
      <div className="grid gap-1">
        <h1 ref={heading} tabIndex={-1} className="font-display text-3xl font-extrabold tracking-tight outline-none sm:text-4xl">
          {STEP_TITLE[step]}
        </h1>
        <p className="text-muted">{STEP_HELP[step]}</p>
      </div>

      {step === WIZARD_STEP.MODE ? (
        <div className="grid gap-4">
          {linkedDeck && settings.deck === linkedDeck ? (
            <p className="rounded-control bg-surface px-4 py-3">
              Deck picked: <strong>{DECKS[linkedDeck].label}</strong>. You can change it in a later step.
            </p>
          ) : null}
          {SELECTABLE_MODES.map((mode: RoomMode) => (
            <ChoiceCard
              key={mode}
              name={radioName}
              value={mode}
              checked={state.mode === mode}
              onChange={() => setState(setMode(state, mode))}
              icon={<Icon icon={MODE_ICON[mode]} size={28} />}
              title={MODE_COPY[mode].title}
              body={MODE_COPY[mode].body}
            />
          ))}
          {state.mode === ROOM_MODE.REMOTE ? (
            <>
              <Segmented<string> info={SETTING_INFO.whoCanJoin} label="Who can join?" value={state.isPublic ? WHO_CAN_JOIN.ANYONE : WHO_CAN_JOIN.INVITED} options={WHO_OPTIONS} onChange={(who) => setState(setOpen(state, who === WHO_CAN_JOIN.ANYONE))} />
              {state.isPublic ? (
                <>
                  <AgeAttestation role={ATTESTATION_ROLE.OPEN_HOST} checked={state.ageAttested} onChange={(ageAttested) => setState({ ...state, ageAttested })} error={shownProblem} />
                  <div className="card p-4 sm:p-5">
                    <Toggle
                      info={SETTING_INFO.joinApproval} label="I approve each person"
                      description="You see their nickname and let them in, or not."
                      checked={state.settings.joinApproval}
                      onChange={(joinApproval) => setState(updateSettings(state, { joinApproval }))}
                      icon={<Icon icon={ICON.SHIELD} size={24} />}
                    />
                  </div>
                  <p className="rounded-control bg-surface px-4 py-3 text-muted">Strangers will see your nickname, deck, number of turns and how many seats are free. Photos are off.</p>
                </>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}

      {step === WIZARD_STEP.AUDIENCE ? (
        <div className="grid gap-4">
          <div className="card p-4 sm:p-5">
            <Toggle
              info={SETTING_INFO.adultRoom} label="18+ room"
              description={state.isPublic ? "Turning this on closes your room to strangers: 18+ rooms are invite only." : "Unlock adult prompts and the Couples (Bold) deck. Off by default."}
              checked={state.isAdult}
              onChange={(isAdult) => setState(setAdult(state, isAdult))}
              icon={<Icon icon={ICON.SHIELD} size={24} />}
            />
          </div>
          {state.isAdult ? (
            <AgeAttestation role={ATTESTATION_ROLE.HOST} checked={state.ageAttested} onChange={(ageAttested) => setState({ ...state, ageAttested })} error={shownProblem} />
          ) : (
            <p className="rounded-control bg-surface px-4 py-3 text-muted">All-ages room: only family-friendly prompts are used, and the adult-only deck stays locked.</p>
          )}
        </div>
      ) : null}

      {step === WIZARD_STEP.NICKNAME ? (
        <TextField
          label="Nickname"
          value={state.nickname}
          onValueChange={(nickname) => setState({ ...state, nickname })}
          error={shownProblem}
          hint="2 to 20 characters. Letters, numbers and emoji are fine."
          aside={`${Array.from(state.nickname).length}/${NICKNAME_MAX_LENGTH}`}
          autoComplete="nickname"
          autoCapitalize="words"
          spellCheck={false}
          enterKeyHint="next"
          autoFocus
        />
      ) : null}

      {step === WIZARD_STEP.DECK ? <DeckPicker selected={settings.deck} isAdult={state.isAdult} adultAccess={adultAccess} onSelect={(deck) => setState(selectDeck(state, deck))} /> : null}

      {step === WIZARD_STEP.SETTINGS ? (
        <div className="grid gap-6">
          <Summary state={state} />
          <LevelPicker levels={deckLevels} selected={settings.difficulties} onChange={(difficulties) => setState(updateSettings(state, { difficulties }))} />
          <Segmented<PromptTypeRule> info={SETTING_INFO.promptTypes} label="What can players be given?" value={settings.promptTypes} options={PROMPT_TYPE_OPTIONS} onChange={(promptTypes) => setState(updateSettings(state, { promptTypes }))} />
          <Segmented<Spinner> info={SETTING_INFO.spinner} label="Spinner" value={settings.spinner} options={SPINNER_OPTIONS} onChange={(spinner) => setState(updateSettings(state, { spinner }))} />
          <Segmented<string>
            info={SETTING_INFO.totalTurns} label="Number of turns in the game"
            value={String(settings.totalTurns)}
            options={TURN_LIMIT_OPTIONS}
            onChange={(value) => setState(updateSettings(state, { totalTurns: Number(value) as typeof settings.totalTurns, ...limitsForTurns(Number(value)) }))}
          />
          <Segmented<string>
            info={SETTING_INFO.skipsPerGame} label="Skips per player (whole game)"
            value={String(settings.skipsPerGame)}
            options={SKIP_OPTIONS}
            onChange={(value) => setState(updateSettings(state, { skipsPerGame: SKIP_CHOICES.find((choice) => String(choice) === value) ?? settings.skipsPerGame }))}
          />
          <Segmented<string>
            info={SETTING_INFO.passesPerGame} label="Passes per player (whole game)"
            value={String(settings.passesPerGame)}
            options={PASS_OPTIONS}
            onChange={(value) => setState(updateSettings(state, { passesPerGame: PASS_CHOICES.find((choice) => String(choice) === value) ?? settings.passesPerGame }))}
          />
          <Segmented<string>
            info={SETTING_INFO.respinsPerTurn} label="Re-spins per turn"
            value={String(settings.respinsPerTurn)}
            options={RESPIN_OPTIONS}
            onChange={(value) => setState(updateSettings(state, { respinsPerTurn: RESPIN_CHOICES.find((choice) => String(choice) === value) ?? settings.respinsPerTurn }))}
          />
          <Slider info={SETTING_INFO.maxPlayers} label={seatsLabel} value={settings.maxPlayers} min={MIN_PLAYERS} max={HARD_MAX_PLAYERS} onChange={(maxPlayers) => setState(updateSettings(state, { maxPlayers }))} />
          <Toggle info={SETTING_INFO.lateJoin} label="Allow late joiners" description="People can still join after the game starts" checked={settings.lateJoin} onChange={(lateJoin) => setState(updateSettings(state, { lateJoin }))} />
        </div>
      ) : null}

      {failure ? (
        <p role="alert" className="rounded-control border-2 border-dare bg-surface px-4 py-3 font-semibold">
          {describeFailure(failure)}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        {index > 0 ? (
          <Button variant={BUTTON_VARIANT.SECONDARY} onClick={() => goTo(steps[index - 1] ?? WIZARD_STEP.MODE)} icon={<Icon icon={ICON.ARROW_BACK} />} disabled={creating}>
            Back
          </Button>
        ) : (
          <span />
        )}
        {isLast ? (
          <Button type="submit" disabled={creating} icon={creating ? <Icon icon={ICON.LOADING} className="motion-loop animate-spin" /> : <Icon icon={ICON.DOOR} />}>
            {creating ? "Creating your room…" : "Create room"}
          </Button>
        ) : (
          <Button type="submit" icon={<Icon icon={ICON.ARROW_RIGHT} />} className="flex-row-reverse">
            Next
          </Button>
        )}
      </div>
    </form>
  );
}

/** The create-a-room wizard. It starts blank (so the server and first client render agree), then restarts once with what this browser remembers. */
export function CreateWizard() {
  const client = useIsClient();
  const adultAccess = useAdultAccess();
  const linkedDeck = useLinkedDeck();
  return <WizardBody key={`${client ? "stored" : "blank"}-${adultAccess ? "adult" : "plain"}-${linkedDeck ?? "any"}`} useStored={client} adultAccess={adultAccess} linkedDeck={linkedDeck} />;
}
