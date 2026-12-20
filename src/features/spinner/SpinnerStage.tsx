"use client";

import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { MOTION, type Motion } from "@/theme/constants";
import { SPINNER, type Spinner } from "../../../shared/game/enums";
import type { PublicPlayer, PublicTurn } from "../../../shared/protocol/snapshot";
import { Avatar } from "../room/Avatar";
import { bySeat } from "../room/viewModel";
import { SEAT_SIZE, SPINNER_DATA, SPIN_STATE } from "./constants";
import { normalizeAngle, seatOffset, seatSize } from "./spinMath";
import { POINTER_TOOLS, Wheel, WheelPointer } from "./tools";
import { useSpin } from "./useSpin";

type Props = {
  players: readonly PublicPlayer[];
  turn: PublicTurn | null;
  tool: Spinner;
  clockOffsetMs: number | null;
  motion: Motion;
  /** Called once when a spin this screen watched comes to rest. */
  onPicked?: (playerId: string) => void;
};

/** Where seat chips sit, as a share of the stage, and the radius the chip sizes are worked out for. */
const RING_RADIUS = 0.4;
const ASSUMED_STAGE_PX = 288;

/** One side of the "who spins, who is picked" strip: a picture beside a role word and the name. */
function Contender({ player, role, pending }: { player: PublicPlayer | undefined; role: string; pending?: string }) {
  return (
    <div className="flex min-w-0 flex-1 items-center justify-center gap-2">
      {player ? (
        <Avatar player={player} size={40} />
      ) : (
        <span aria-hidden="true" className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border-[3px] border-dashed border-border font-display text-xl font-extrabold text-muted">
          ?
        </span>
      )}
      <span className="grid min-w-0 text-left leading-tight">
        <span className="text-xs font-bold uppercase tracking-wide text-muted">{role}</span>
        <span className="truncate text-sm font-semibold">{player ? player.nickname : pending}</span>
      </span>
    </div>
  );
}

const percent = (unit: number) => `${(50 + unit * RING_RADIUS * 100).toFixed(3)}%`;

/**
 * The table: every seat on a ring and a spinner in the middle. The seat order comes from the server's plan
 * when there is one, so the picture and the result always agree.
 */
export function SpinnerStage({ players, turn, tool, clockOffsetMs, motion, onPicked }: Props) {
  const plan = turn?.spin ?? null;
  // The board fills the space the screen leaves it, so the seat chips are sized from the real board width.
  const [stagePx, setStagePx] = useState(ASSUMED_STAGE_PX);
  const measure = useCallback((node: HTMLDivElement | null) => {
    if (node === null) return;
    const observer = new ResizeObserver(() => setStagePx(Math.max(node.clientWidth, 1)));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const { angle, state } = useSpin(plan, clockOffsetMs, motion);
  const seats = useMemo(() => {
    const ordered = bySeat(players);
    if (plan === null) return ordered;
    const byId = new Map(ordered.map((player) => [player.id, player] as const));
    const planned = plan.seatIds.map((id) => byId.get(id)).filter((player): player is PublicPlayer => player !== undefined);
    return planned.length === plan.seatIds.length ? planned : ordered;
  }, [players, plan]);

  const revealed = state === SPIN_STATE.SETTLED && turn?.targetId != null;
  const target = revealed ? seats.find((player) => player.id === turn?.targetId) : undefined;
  const size = seatSize(seats.length, stagePx * RING_RADIUS, SEAT_SIZE);
  const isWheel = tool === SPINNER.WHEEL;
  const PointerTool = isWheel ? null : POINTER_TOOLS[tool];
  const turning = state === SPIN_STATE.SPINNING;

  const targetId = target?.id ?? null;
  const previousState = useRef(state);
  const reportPicked = useEffectEvent((id: string) => onPicked?.(id));
  useEffect(() => {
    const before = previousState.current;
    previousState.current = state;
    if (before === SPIN_STATE.SPINNING && state === SPIN_STATE.SETTLED && targetId !== null) reportPicked(targetId);
  }, [state, targetId]);

  const spinner = seats.find((player) => player.id === turn?.spinnerId);
  const announcement = turning ? "Spinning…" : target ? `${target.nickname} was picked.` : "";
  const rotation = { transform: `rotate(${isWheel ? -angle : angle}deg)` };

  return (
    <div
      className="spinner"
      {...{
        [SPINNER_DATA.TOOL]: tool,
        [SPINNER_DATA.STATE]: state,
        [SPINNER_DATA.ANGLE]: normalizeAngle(angle).toFixed(3),
        [SPINNER_DATA.TARGET]: target?.id ?? "",
      }}
    >
      {spinner ? (
        <div className="spinner-matchup" aria-label="Who spins and who is picked">
          {target && target.id === spinner.id ? (
            // The spin can land on the person who spun: show them once, not as their own opponent.
            <Contender player={spinner} role="Spun and picked" />
          ) : (
            <>
              <Contender player={spinner} role="Spins" />
              <span aria-hidden="true" className="font-display text-lg font-extrabold text-muted">
                vs
              </span>
              <Contender player={target} role="Picked" pending={turning ? "Spinning…" : "Nobody yet"} />
            </>
          )}
        </div>
      ) : null}
      <div className="spinner-fit">
      <div ref={measure} className="spinner-stage" role="img" aria-label={`${tool} spinner with ${seats.length} players`}>
        {isWheel ? null : (
          <ul className="spinner-ring" aria-hidden="true">
            {seats.map((player, index) => {
              const { x, y } = seatOffset(index, seats.length);
              const picked = target?.id === player.id;
              return (
                <li key={player.id} className="spinner-chip" data-picked={picked ? "true" : undefined} {...{ [SPINNER_DATA.SEAT]: index }} style={{ left: percent(x), top: percent(y) }}>
                  <Avatar player={player} size={size} />
                </li>
              );
            })}
          </ul>
        )}
        <div className={isWheel ? "spinner-turner spinner-turner-wheel" : "spinner-turner"} style={rotation}>
          {isWheel ? <Wheel names={seats.map((player) => player.nickname)} colors={seats.map((player) => player.color)} /> : PointerTool ? <PointerTool /> : null}
        </div>
        {isWheel ? <WheelPointer /> : null}
      </div>
      </div>
      <p className="spinner-caption" aria-live="polite" data-motion-aware={motion === MOTION.OFF ? "off" : undefined}>
        {announcement}
      </p>
    </div>
  );
}
