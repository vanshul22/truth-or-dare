import { Illustration } from "./Illustration";

/** A shield with "18+": the adult-content notice. */
export function AgeGate({ title, className }: { title?: string; className?: string }) {
  return (
    <Illustration viewBox="0 0 160 160" title={title} className={className}>
      <path d="M80 12l56 20v44c0 36-24 62-56 74-32-12-56-38-56-74V32z" className="fill-surface stroke-dare" strokeWidth="6" strokeLinejoin="round" />
      <path d="M80 28l42 15v33c0 28-18 48-42 58-24-10-42-30-42-58V43z" className="fill-dare" opacity="0.14" />
      <text x="80" y="92" textAnchor="middle" fontSize="40" fontWeight="800" className="fill-dare" style={{ fontFamily: "var(--ff-display)" }}>
        18+
      </text>
      <circle cx="132" cy="28" r="6" className="fill-truth" />
      <circle cx="26" cy="132" r="4" className="fill-primary" />
    </Illustration>
  );
}
