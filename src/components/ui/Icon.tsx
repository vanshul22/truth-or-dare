import type { AppIcon } from "@/icons/icons";
import { ICON_SIZE } from "@/icons/icons";

type IconProps = {
  icon: AppIcon;
  size?: number;
  /** Set when the icon carries meaning alone. Omit it when a visible label sits beside it. */
  label?: string;
  className?: string;
};

/** Draws an icon with the active theme's stroke weight. Decorative unless it has a label. */
export function Icon({ icon: Glyph, size = ICON_SIZE.MD, label, className = "" }: IconProps) {
  return <Glyph size={size} className={`icon shrink-0 ${className}`} aria-hidden={label ? undefined : true} aria-label={label} role={label ? "img" : undefined} />;
}
