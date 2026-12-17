import { ICON } from "@/icons/icons";
import { Icon } from "./Icon";

type ChipProps = { className?: string };

/** Truth and dare are always icon + word + colour, never colour alone. */
export function TruthChip({ className = "" }: ChipProps) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-control bg-truth px-3 py-1 text-sm font-bold text-on-truth ${className}`}>
      <Icon icon={ICON.TRUTH} size={16} />
      Truth
    </span>
  );
}

export function DareChip({ className = "" }: ChipProps) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-control bg-dare px-3 py-1 text-sm font-bold text-on-dare ${className}`}>
      <Icon icon={ICON.DARE} size={16} />
      Dare
    </span>
  );
}

/** Marks 18+ decks and rooms. */
export function AdultBadge({ className = "" }: ChipProps) {
  return <span className={`rounded-control border-2 border-dare bg-surface px-2 py-0.5 text-xs font-extrabold tracking-wide text-text ${className}`}>18+</span>;
}
