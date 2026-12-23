"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Segmented, Toggle } from "@/components/ui/Controls";
import { InfoTip } from "@/components/ui/InfoTip";
import { Icon } from "@/components/ui/Icon";
import { ICON, SPINNER_ICON } from "@/icons/icons";
import { HARD_MAX_PLAYERS, MIN_PLAYERS } from "../../../shared/game/constants";
import { missingTypes } from "../../../shared/game/custom-questions";
import { DECKS, isDeckAllowed } from "../../../shared/game/decks";
import { DECK_IDS, DIFFICULTY, QUESTION_SOURCE, ROOM_MODE, ROOM_STATUS, SKIP_UNLIMITED, type Difficulty } from "../../../shared/game/enums";
import type { RoomSettings, SettingKey, SettingsPatch } from "../../../shared/game/settings";
import { canChangeSetting, limitsForTurns, PASS_CHOICES, RESPIN_CHOICES, SKIP_CHOICES, TURN_LIMIT_CHOICES, TURN_TIMER_CHOICES } from "../../../shared/game/settings-options";
import { COMMAND_TYPE } from "../../../shared/protocol/command-types";
import type { RoomSnapshot } from "../../../shared/protocol/snapshot";
import type { CommandInput, CommandResult } from "@/realtime/roomClient";
import { describeCommandError } from "./copy";
import { CustomQuestionsEditor } from "./CustomQuestionsEditor";
import { SETTING_INFO } from "./settingInfo";
import {
  DIFFICULTY_LABEL,
  PROMPT_TYPE_OPTIONS,
  QUESTION_SOURCE_OPTIONS,
  respinLabel,
  timerLabel,
  SELECTION_OPTIONS,
  SPIN_LENGTH_OPTIONS,
  SPINNER_OPTIONS,
  summarizeSettings,
  skipLabel,
  WHO_CAN_SPIN_OPTIONS,
} from "./settingsOptions";
import { Stepper } from "./Stepper";
import { deckLabel, settingsPhaseOf } from "./viewModel";

type Send = (command: CommandInput) => Promise<CommandResult>;

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-4">
      <h3 className="font-display text-lg font-bold">{title}</h3>
      {children}
    </section>
  );
}

/** What everyone but the host sees: the current settings, read only. */
export function SettingsSummary({ room }: { room: RoomSnapshot }) {
  return (
    <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
      {summarizeSettings(room.settings, deckLabel(room), room.customQuestions).map((row) => (
        <div key={row.name} className="flex items-baseline justify-between gap-3 border-b border-border py-1.5">
          <dt className="text-sm text-muted">{row.name}</dt>
          <dd className="text-right font-semibold">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The host's controls. Each change is sent at once; the screen updates when the room confirms it. */
export function GameSettingsEditor({ room, send }: { room: RoomSnapshot; send: Send }) {
  const [error, setError] = useState<string | null>(null);
  const phase = settingsPhaseOf(room);
  const { settings } = room;
  const locked = (key: SettingKey) => !canChangeSetting(key, phase);
  const anyLocked = (["deck", "difficulties", "skipsPerGame", "passesPerGame", "totalTurns"] as const).some(locked);

  async function change(patch: SettingsPatch) {
    const result = await send({ type: COMMAND_TYPE.ROOM_UPDATE_SETTINGS, patch });
    setError(result.ok ? null : describeCommandError(result.code, result.details));
  }

  const ownQuestions = settings.questionSource === QUESTION_SOURCE.CUSTOM;

  // Once a game has started the room refuses "Our own" until the list can be played, so the question box
  // opens first and the switch is sent as soon as the list is ready.
  const [preparing, setPreparing] = useState(false);
  const listReady = missingTypes(room.customQuestions.list ?? [], settings.promptTypes).length === 0;
  const waiting = preparing && !ownQuestions;
  useEffect(() => {
    if (waiting && listReady) void send({ type: COMMAND_TYPE.ROOM_UPDATE_SETTINGS, patch: { questionSource: QUESTION_SOURCE.CUSTOM } });
  }, [waiting, listReady, send]);

  function chooseSource(questionSource: RoomSettings["questionSource"]) {
    const needsList = questionSource === QUESTION_SOURCE.CUSTOM && room.status !== ROOM_STATUS.LOBBY && !listReady;
    setPreparing(needsList);
    setError(null);
    if (!needsList) void change({ questionSource });
  }
  const deckLevels = DECKS[settings.deck].difficulties;
  function toggleDifficulty(level: Difficulty) {
    const has = settings.difficulties.includes(level);
    const next = has ? settings.difficulties.filter((entry) => entry !== level) : [...settings.difficulties, level];
    // Keep the levels in their natural order, and always at least one.
    const ordered = Object.values(DIFFICULTY).filter((entry) => next.includes(entry));
    if (ordered.length > 0) void change({ difficulties: ordered });
  }

  return (
    <div className="grid gap-7">
      {anyLocked ? (
        <p className="flex items-start gap-2 rounded-control border border-border bg-surface p-3 text-sm">
          <Icon icon={ICON.LOCK} size={18} className="mt-0.5 shrink-0" />A turn is in progress, so some settings are locked until it ends.
        </p>
      ) : null}
      {/* Sticky, so a refusal stays in view however far down the list the host was when they changed something. */}
      <p role="alert" className="sticky top-0 z-10 -mx-1 rounded-control border-2 border-dare bg-surface px-3 py-2 text-sm font-semibold shadow-card empty:hidden">
        {error}
      </p>

      <Group title="Questions">
        <Segmented
          disabled={locked("questionSource")}
          info={SETTING_INFO.questionSource}
          label="Where do the questions come from?"
          value={waiting ? QUESTION_SOURCE.CUSTOM : settings.questionSource}
          options={QUESTION_SOURCE_OPTIONS}
          onChange={chooseSource}
        />
        {waiting ? <p className="text-sm font-semibold" role="status">Add your questions below. The game switches to them as soon as the list is ready.</p> : null}
        {ownQuestions || waiting ? <CustomQuestionsEditor room={room} send={send} /> : <p className="text-xs text-muted">Ready-made questions come from the deck you pick below. Choose “Our own” to type your own for this room.</p>}
      </Group>

      <Group title="Cards">
        {ownQuestions ? null : (
        <>
        <div className="relative grid gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="setting-deck" className="text-sm font-semibold text-muted">
              Deck
            </label>
            <InfoTip label="Deck" text={SETTING_INFO.deck} />
          </div>
          <select
            id="setting-deck"
            value={settings.deck}
            disabled={locked("deck")}
            onChange={(event) => void change({ deck: event.target.value as RoomSettings["deck"] })}
            className="min-h-12 w-full rounded-control border-2 border-border bg-surface px-3 text-base text-text disabled:opacity-50"
          >
            {DECK_IDS.filter((deck) => isDeckAllowed(deck, room.isAdult)).map((deck) => (
              <option key={deck} value={deck}>
                {DECKS[deck].label}
              </option>
            ))}
          </select>
        </div>
        <fieldset className="relative min-w-0" aria-label="Difficulty">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-muted">Difficulty</span>
            <InfoTip label="Difficulty" text={SETTING_INFO.difficulties} />
          </div>
          <div className="flex flex-wrap gap-2">
            {deckLevels.map((level) => (
              <label key={level} className="btn motion-lift inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 border border-border bg-surface px-4 text-sm font-semibold has-checked:border-primary has-checked:bg-primary has-checked:text-on-primary has-disabled:opacity-50 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary">
                <input type="checkbox" checked={settings.difficulties.includes(level)} disabled={locked("difficulties")} onChange={() => toggleDifficulty(level)} className="sr-only" />
                {DIFFICULTY_LABEL[level]}
              </label>
            ))}
          </div>
        </fieldset>
        </>
        )}
        <Segmented disabled={locked("promptTypes")} info={SETTING_INFO.promptTypes} label="Truth or dare" value={settings.promptTypes} options={PROMPT_TYPE_OPTIONS} onChange={(promptTypes) => void change({ promptTypes })} />
        <Toggle disabled={locked("avoidRepeat")} info={SETTING_INFO.avoidRepeat} label="Avoid repeating a player" description="Nobody is picked twice in a row." checked={settings.avoidRepeat} onChange={(avoidRepeat) => void change({ avoidRepeat })} />
      </Group>

      <Group title="Spinning">
        <Segmented
          info={SETTING_INFO.spinner} label="Spinner"
          value={settings.spinner}
          options={SPINNER_OPTIONS.map((option) => ({ ...option, icon: <Icon icon={SPINNER_ICON[option.value]} size={18} /> }))}
          onChange={(spinner) => void change({ spinner })}
        />
        <Segmented disabled={locked("spinLength")} info={SETTING_INFO.spinLength} label="Spin length" value={settings.spinLength} options={SPIN_LENGTH_OPTIONS} onChange={(spinLength) => void change({ spinLength })} />
        <Segmented disabled={locked("selection")} info={SETTING_INFO.selection} label="Who's next" value={settings.selection} options={SELECTION_OPTIONS} onChange={(selection) => void change({ selection })} />
        <Segmented disabled={locked("whoCanSpin")} info={SETTING_INFO.whoCanSpin} label="Who can spin" value={settings.whoCanSpin} options={WHO_CAN_SPIN_OPTIONS} onChange={(whoCanSpin) => void change({ whoCanSpin })} />
      </Group>

      <Group title="Turns">
        <Segmented disabled={locked("totalTurns")} info={SETTING_INFO.totalTurns} label="Number of turns (set before the game starts)" value={String(settings.totalTurns)} options={TURN_LIMIT_CHOICES.map((choice) => ({ value: String(choice), label: String(choice) }))} onChange={(value) => void change({ totalTurns: Number(value) as (typeof TURN_LIMIT_CHOICES)[number], ...limitsForTurns(Number(value)) })} />
        <p className="text-xs text-muted">About {Math.max(1, Math.round(settings.totalTurns / Math.max(1, room.players.length)))} turns each with {room.players.length} players. Skips and passes follow the number of turns, and you can still change them.</p>
        <Segmented disabled={locked("skipsPerGame")} info={SETTING_INFO.skipsPerGame} label="Skips per player (whole game)" value={String(settings.skipsPerGame)} options={SKIP_CHOICES.map((choice) => ({ value: String(choice), label: skipLabel(choice) }))} onChange={(value) => void change({ skipsPerGame: value === SKIP_UNLIMITED ? SKIP_UNLIMITED : (Number(value) as 0 | 1 | 2 | 3 | 5) })} />
        <Segmented disabled={locked("passesPerGame")} info={SETTING_INFO.passesPerGame} label="Passes per player (whole game)" value={String(settings.passesPerGame)} options={PASS_CHOICES.map((choice) => ({ value: String(choice), label: String(choice) }))} onChange={(value) => void change({ passesPerGame: Number(value) as (typeof PASS_CHOICES)[number] })} />
        <Segmented disabled={locked("respinsPerTurn")} info={SETTING_INFO.respinsPerTurn} label="Re-spins per turn" value={String(settings.respinsPerTurn)} options={RESPIN_CHOICES.map((choice) => ({ value: String(choice), label: respinLabel(choice) }))} onChange={(value) => void change({ respinsPerTurn: Number(value) })} />
        <Segmented disabled={locked("turnTimerSec")} info={SETTING_INFO.turnTimerSec} label="Prompt timer" value={String(settings.turnTimerSec)} options={TURN_TIMER_CHOICES.map((choice) => ({ value: String(choice), label: timerLabel(choice) }))} onChange={(value) => void change({ turnTimerSec: Number(value) as (typeof TURN_TIMER_CHOICES)[number] })} />
      </Group>

      <Group title="The room">
        <Stepper
          info={SETTING_INFO.maxPlayers} label="Max players"
          value={settings.maxPlayers}
          min={Math.max(MIN_PLAYERS, room.players.length)}
          max={HARD_MAX_PLAYERS}
          disabled={locked("maxPlayers")}
          hint={locked("maxPlayers") ? "Can only change in the lobby." : undefined}
          onChange={(maxPlayers) => void change({ maxPlayers })}
        />
        <Toggle disabled={locked("lateJoin")} info={SETTING_INFO.lateJoin} label="Allow late joining" description="Let people join after the game has started." checked={settings.lateJoin} onChange={(lateJoin) => void change({ lateJoin })} />
        <Toggle disabled={locked("playerQuestions")} info={SETTING_INFO.playerQuestions} label="Players can ask their own" description="Anyone but the picked player can give them a question, once per turn." checked={settings.playerQuestions} onChange={(playerQuestions) => void change({ playerQuestions })} />
        {room.isPublic ? (
          <Toggle disabled={locked("joinApproval")} info={SETTING_INFO.joinApproval} label="I approve each person" description="People who ask to join wait until you let them in." checked={settings.joinApproval} onChange={(joinApproval) => void change({ joinApproval })} />
        ) : (
          <Toggle disabled={locked("allowPhotos")} info={SETTING_INFO.allowPhotos} label="Allow player photos" description="Players can add a photo next to their avatar. Photos are not checked automatically, so turn this on only with people you trust. Turning it off deletes every photo." checked={settings.allowPhotos} onChange={(allowPhotos) => void change({ allowPhotos })} />
        )}
        {room.mode === ROOM_MODE.LOCAL ? null : (
          <Toggle disabled={locked("chat")} info={SETTING_INFO.chat} label="Chat and reactions" description="Players can message each other and send emoji. Messages are never saved and vanish when the room closes." checked={settings.chat} onChange={(chat) => void change({ chat })} />
        )}
        <Toggle disabled={locked("showPassCounts")} info={SETTING_INFO.showPassCounts} label="Show pass counts in results" checked={settings.showPassCounts} onChange={(showPassCounts) => void change({ showPassCounts })} />
      </Group>
    </div>
  );
}
