import { useId, type ReactNode } from "react";

type IllustrationProps = {
  viewBox: string;
  /** A short description. Omit it for decoration, and the picture is hidden from screen readers. */
  title?: string;
  className?: string;
  children: ReactNode;
};

/**
 * The frame every illustration shares. Shapes inside use the theme's colours through Tailwind
 * utilities (`fill-primary`, `stroke-border`), so one drawing suits all six themes in light and dark.
 */
export function Illustration({ viewBox, title, className = "", children }: IllustrationProps) {
  const titleId = useId();
  return (
    <svg
      viewBox={viewBox}
      xmlns="http://www.w3.org/2000/svg"
      className={`h-auto w-full ${className}`}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-labelledby={title ? titleId : undefined}
    >
      {title ? <title id={titleId}>{title}</title> : null}
      {children}
    </svg>
  );
}
