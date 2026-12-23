import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { ICON } from "@/icons/icons";
import { ROUTES } from "@/features/entry/constants";

/** The one way to reach the developer that the site publishes. */
export const CONTACT_EMAIL = "vkvanshulkesharwani54+truthanddare@gmail.com";
export const CONTACT_HREF = `mailto:${CONTACT_EMAIL}`;
/** Where people can chip in to keep the game free. */
export const SUPPORT_URL = "https://buymeacoffee.com/vanshul22";

const LINK = "inline-flex min-h-11 min-w-11 items-center underline-offset-4 hover:underline";

export function SiteFooter() {
  return (
    <footer className="site-chrome relative z-20 mx-auto mt-16 w-full max-w-5xl border-t border-border px-4 py-6 text-sm text-muted">
      <nav aria-label="Footer" className="flex flex-wrap gap-x-5">
        <Link href={ROUTES.RULES} className={LINK}>
          How to play
        </Link>
        <Link href={ROUTES.PRIVACY} className={LINK}>
          Privacy
        </Link>
        <Link href={ROUTES.DESIGN} className={LINK}>
          Look and feel
        </Link>
        <a href={CONTACT_HREF} className={LINK}>
          Contact me
        </a>
        <a href={SUPPORT_URL} className={`${LINK} gap-1.5 font-semibold text-text`} target="_blank" rel="noopener noreferrer">
          <Icon icon={ICON.COFFEE} size={18} /> Buy me a coffee
        </a>
      </nav>
      <p className="mt-2">Free to play, no sign-up.</p>
    </footer>
  );
}
