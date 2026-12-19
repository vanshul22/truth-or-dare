import Link from "next/link";
import { ROUTES } from "@/features/entry/constants";
import { SPINNER_ICON } from "@/icons/icons";
import { PreferencesDialog } from "./PreferencesDialog";
import { Icon } from "./ui/Icon";

const NAV = [
  { href: ROUTES.CREATE, label: "Create" },
  { href: ROUTES.JOIN, label: "Join" },
  { href: ROUTES.RULES, label: "Rules" },
] as const;

const NAV_LINK = "inline-flex min-h-11 items-center rounded-control px-3 text-sm font-semibold hover:bg-surface";

export function SiteHeader() {
  return (
    <header className="site-chrome relative z-20 mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-2 gap-y-0 px-4 py-2">
      <Link href={ROUTES.HOME} className="inline-flex min-h-11 items-center gap-2 font-display text-lg font-extrabold">
        <Icon icon={SPINNER_ICON.bottle} size={26} className="text-primary" />
        Truth or Dare
      </Link>
      <nav aria-label="Main" className="ml-auto flex items-center">
        {NAV.map((item) => (
          <Link key={item.href} href={item.href} className={NAV_LINK}>
            {item.label}
          </Link>
        ))}
        <PreferencesDialog />
      </nav>
    </header>
  );
}
