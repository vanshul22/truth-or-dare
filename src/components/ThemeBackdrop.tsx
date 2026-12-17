/**
 * The decorative layer behind every page: glow orbs and a grid floor (Neon), a grid horizon and
 * pixel stars (Retro), floating confetti (Playful). All of it is hidden by CSS unless its theme is
 * active, it never takes pointer events, and it animates transforms only. Minimal, Classic and
 * Bubble draw their atmosphere elsewhere (page background or BubbleField).
 */
export function ThemeBackdrop() {
  return (
    <div className="backdrop" aria-hidden="true">
      <div className="bd-orbs motion-loop" />
      <div className="bd-floor">{/* the moving grid is its ::before */}</div>
      <div className="bd-stars motion-loop" />
      <div className="bd-confetti bd-confetti-a motion-loop" />
      <div className="bd-confetti bd-confetti-b motion-loop" />
      <div className="bd-confetti bd-confetti-c motion-loop" />
    </div>
  );
}
