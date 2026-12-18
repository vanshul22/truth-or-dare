"use client";

import { useEffect, useRef, useState } from "react";
import { MOTION, type Motion } from "@/theme/constants";
import { SPIN_STATE, type SpinState } from "./constants";
import { nextChangeAt, normalizeAngle, spinAngle, spinState, type SpinTimes } from "./spinMath";

type View = { angle: number; state: SpinState };

/**
 * Drives the pointer from the server's plan and this device's estimate of the server clock. Frames are a
 * pure function of the time (see spinMath), so a device that opens the room mid-spin, or wakes from sleep,
 * shows the same picture as everyone else. Off motion sleeps until the start and the reveal.
 */
export function useSpin(plan: SpinTimes | null, clockOffsetMs: number | null, motion: Motion): View {
  const [view, setView] = useState<View>({ angle: 0, state: SPIN_STATE.IDLE });
  const restAngle = useRef(0);
  const startAt = plan?.startAt ?? null;
  const revealAt = plan?.revealAt ?? null;
  const finalAngle = plan?.finalAngle ?? null;

  useEffect(() => {
    const times: SpinTimes | null = startAt === null || revealAt === null || finalAngle === null ? null : { startAt, revealAt, finalAngle };
    if (times === null) return undefined;
    const rest = restAngle.current;
    const offset = clockOffsetMs ?? 0;
    let frame = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;

    const tick = () => {
      if (stopped) return;
      const serverNow = Date.now() + offset;
      const state = spinState(times, serverNow);
      setView({ angle: spinAngle({ plan: times, serverNow, restAngle: rest, motion }), state });
      if (state === SPIN_STATE.SETTLED) {
        restAngle.current = normalizeAngle(times.finalAngle);
        return;
      }
      const next = nextChangeAt(times, serverNow, motion);
      if (next === null) return;
      if (motion === MOTION.OFF) timer = setTimeout(tick, Math.max(0, next - serverNow));
      else frame = requestAnimationFrame(tick);
    };

    if (motion === MOTION.OFF) timer = setTimeout(tick, 0);
    else frame = requestAnimationFrame(tick);
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [startAt, revealAt, finalAngle, clockOffsetMs, motion]);

  return plan === null ? { angle: view.angle, state: SPIN_STATE.IDLE } : view;
}
