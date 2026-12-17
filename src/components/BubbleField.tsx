import type { CSSProperties } from "react";

/** Positions are fixed (not random) so the server and browser render the same markup. */
const BUBBLES = [
  { x: "6%", size: "5.5rem", duration: "19s", delay: "-3s", drift: "4vw" },
  { x: "14%", size: "2.5rem", duration: "14s", delay: "-9s", drift: "-3vw" },
  { x: "24%", size: "4rem", duration: "22s", delay: "-14s", drift: "5vw" },
  { x: "35%", size: "1.75rem", duration: "12s", delay: "-6s", drift: "2vw" },
  { x: "46%", size: "6.5rem", duration: "26s", delay: "-18s", drift: "-5vw" },
  { x: "57%", size: "3rem", duration: "16s", delay: "-1s", drift: "3vw" },
  { x: "68%", size: "2rem", duration: "13s", delay: "-11s", drift: "-2vw" },
  { x: "77%", size: "4.5rem", duration: "21s", delay: "-7s", drift: "4vw" },
  { x: "86%", size: "2.75rem", duration: "15s", delay: "-16s", drift: "-4vw" },
  { x: "94%", size: "5rem", duration: "24s", delay: "-4s", drift: "-3vw" },
] as const;

/** Drifting bubbles for the Bubble theme. CSS hides it for every other theme; it animates transforms only. */
export function BubbleField() {
  return (
    <div className="bubble-field" aria-hidden="true">
      {BUBBLES.map((bubble) => (
        <span
          key={bubble.x}
          className="bubble motion-loop"
          style={{ "--x": bubble.x, "--size": bubble.size, "--duration": bubble.duration, "--delay": bubble.delay, "--drift": bubble.drift } as CSSProperties}
        />
      ))}
    </div>
  );
}
