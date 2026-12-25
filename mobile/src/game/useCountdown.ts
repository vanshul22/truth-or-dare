import { useEffect, useState } from "react";
import { msUntilNextSecond } from "../../../src/features/turn/timerMath";

/** Milliseconds left until a server time, ticking once a second; null when there is nothing to count. */
export function useCountdown(endsAt: number | null, frozenLeftMs: number | null, clockOffsetMs: number | null): number | null {
  const offset = clockOffsetMs ?? 0;
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    if (endsAt === null) return undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      const value = Math.max(0, endsAt - (Date.now() + offset));
      setLeft(value);
      if (value > 0) timer = setTimeout(tick, msUntilNextSecond(value));
    };
    timer = setTimeout(tick, 0);
    return () => clearTimeout(timer);
  }, [endsAt, offset]);

  return frozenLeftMs ?? (endsAt === null ? null : left);
}
