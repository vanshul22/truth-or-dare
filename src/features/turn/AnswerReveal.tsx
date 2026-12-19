import type { Reveal } from "./turnView";

const LONG_ANSWER = 60;

/** What the last player answered, for everyone. The question is shortened; the answer is shown whole. */
export function AnswerReveal({ reveal }: { reveal: Reveal }) {
  // A long answer takes smaller type, so the button under it stays on a small phone.
  const long = reveal.answer.length > LONG_ANSWER;
  return (
    <section aria-live="polite" aria-label="Last answer" className="grid w-full max-w-sm gap-1 text-center">
      <p className="text-sm font-semibold text-muted">{reveal.name} answered:</p>
      <p className={`rounded-card border-2 border-truth bg-surface px-3 py-2 font-semibold break-words ${long ? "text-sm leading-snug" : ""}`}>{reveal.answer}</p>
      <p className="line-clamp-2 text-xs text-muted [@media(max-height:600px)]:line-clamp-1">{reveal.question}</p>
    </section>
  );
}
