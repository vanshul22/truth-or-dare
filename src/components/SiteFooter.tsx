import Link from "next/link";
import { ROUTES } from "@/features/entry/constants";

export const REPOSITORY_URL = "https://github.com/vanshul22/truth-or-dare";

const LINK = "inline-flex min-h-11 min-w-11 items-center underline-offset-4 hover:underline";

export function SiteFooter() {
  return (
    <footer className="relative z-20 mx-auto mt-16 w-full max-w-5xl border-t border-border px-4 py-6 text-sm text-muted">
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
        <Link href={ROUTES.STATUS} className={LINK}>
          System status
        </Link>
        <a href={REPOSITORY_URL} className={LINK} rel="noreferrer">
          Source code
        </a>
      </nav>
      <p className="mt-2">Free to play, no sign-up. Adult prompts appear only in rooms that were created as 18+.</p>
    </footer>
  );
}
