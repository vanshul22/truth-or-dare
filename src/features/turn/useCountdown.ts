"use client";

import { useEffect, useState } from "react";
import { msUntilNextSecond } from "./timerMath";

/**
 * Milliseconds left until `endsAt` (a server time), or null when there is nothing to count down. While the
 * game is paused the server sends the frozen time left instead, which is returned as it is. The display
 * re-renders once per second, on the second boundary.
 */
export function useCountdown(endsAt: number | null, frozenLeftMs: number | null, clockOffsetMs: number | null): number | null {
  const offset = clockOffsetMs ?? 0;
  const compute = () => (endsAt === null ? null : Math.max(0, endsAt - (Date.now() + offset)));
  const [left, setLeft] = useState<number | null>(compute);

  useEffect(() => {
    if (endsAt === null) return undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      const value = Math.max(0, endsAt - (Date.now() + offset));
      setLeft(value);
      if (value > 0) timer = setTimeout(tick, msUntilNextSecond(value));
    };
    tick();
    return () => {
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [endsAt, offset]);

  return frozenLeftMs ?? (endsAt === null ? null : left);
}
