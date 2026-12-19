import { WIZARD_STEP, type WizardStep } from "./wizard";

const STEP_LABEL: Record<WizardStep, string> = {
  [WIZARD_STEP.MODE]: "Mode",
  [WIZARD_STEP.AUDIENCE]: "Audience",
  [WIZARD_STEP.NICKNAME]: "You",
  [WIZARD_STEP.DECK]: "Deck",
  [WIZARD_STEP.SETTINGS]: "Rules",
};

/** "Step 2 of 5" for screen readers, and a row of dots with labels for everyone else. */
export function StepIndicator({ current, steps }: { current: WizardStep; steps: readonly WizardStep[] }) {
  const index = steps.indexOf(current);
  return (
    <nav aria-label="Progress" className="mb-6">
      <p className="sr-only">
        Step {index + 1} of {steps.length}: {STEP_LABEL[current]}
      </p>
      <ol className="flex items-center gap-2" aria-hidden="true">
        {steps.map((step, position) => (
          <li key={step} className="flex flex-1 flex-col gap-1.5">
            <span className={`h-2 rounded-full ${position <= index ? "bg-primary" : "bg-border"}`} />
            <span className={`hidden text-xs font-semibold sm:block ${position === index ? "text-text" : "text-muted"}`}>{STEP_LABEL[step]}</span>
          </li>
        ))}
      </ol>
    </nav>
  );
}
