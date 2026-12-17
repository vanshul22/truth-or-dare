import type { ButtonHTMLAttributes, ReactNode } from "react";

export const BUTTON_VARIANT = { PRIMARY: "primary", SECONDARY: "secondary", GHOST: "ghost", TRUTH: "truth", DARE: "dare" } as const;
export type ButtonVariant = (typeof BUTTON_VARIANT)[keyof typeof BUTTON_VARIANT];

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  [BUTTON_VARIANT.PRIMARY]: "btn-primary bg-primary text-on-primary",
  [BUTTON_VARIANT.SECONDARY]: "bg-surface text-text border border-border",
  [BUTTON_VARIANT.GHOST]: "bg-transparent text-text hover:bg-surface",
  [BUTTON_VARIANT.TRUTH]: "bg-truth text-on-truth",
  [BUTTON_VARIANT.DARE]: "bg-dare text-on-dare",
};

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  icon?: ReactNode;
};

/** 44px minimum height everywhere: this is a touch-first game. */
export function Button({ variant = BUTTON_VARIANT.PRIMARY, icon, className = "", children, type = "button", ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={`btn motion-lift inline-flex min-h-11 items-center justify-center gap-2 px-5 py-2 font-semibold transition-transform duration-150 hover:brightness-110 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 ${VARIANT_CLASS[variant]} ${className}`}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}
