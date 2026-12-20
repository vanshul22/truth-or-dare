import { forwardRef } from "react";
import type { LucideProps } from "lucide-react";

/**
 * Icons Lucide does not have, drawn on its 24px grid with round caps and joins so they sit
 * beside it. They accept the same props and inherit `currentColor`.
 */
function createIcon(displayName: string, paths: ReactNodeFactory) {
  const Component = forwardRef<SVGSVGElement, LucideProps>(function CustomIcon({ size = 24, strokeWidth = 2, className, ...rest }, ref) {
    return (
      <svg
        ref={ref}
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        {...rest}
      >
        {paths()}
      </svg>
    );
  });
  Component.displayName = displayName;
  return Component;
}
type ReactNodeFactory = () => React.ReactNode;

/** A bottle lying at an angle, ready to spin. */
export const BottleIcon = createIcon("BottleIcon", () => (
  <>
    <path d="M7.5 20.5 4 17a2 2 0 0 1 0-2.8l7.6-7.6a2 2 0 0 1 2.8 0l3 3a2 2 0 0 1 0 2.8L9.8 20.5a2 2 0 0 1-2.3 0Z" />
    <path d="m14.5 6.5 3.2-3.2a1.4 1.4 0 0 1 2 0l1 1a1.4 1.4 0 0 1 0 2L17.5 9.5" />
    <path d="m8 12 4 4" />
  </>
));

/** A wheel split into segments with a pointer on top. */
export const WheelIcon = createIcon("WheelIcon", () => (
  <>
    <circle cx="12" cy="13" r="8" />
    <path d="M12 5v16M4 13h16M6.3 7.3l11.4 11.4M17.7 7.3 6.3 18.7" />
    <path d="M12 1.5v3" />
  </>
));

/** A spoon, bowl up. */
export const SpoonIcon = createIcon("SpoonIcon", () => (
  <>
    <ellipse cx="12" cy="7" rx="4" ry="5" />
    <path d="M12 12v10" />
  </>
));
