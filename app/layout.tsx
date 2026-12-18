import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { BubbleField } from "@/components/BubbleField";
import { ThemeBackdrop } from "@/components/ThemeBackdrop";
import { publicEnv } from "@/config/env";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { PrefsEffects } from "@/prefs/PrefsEffects";
import { THEME_INIT_SCRIPT_PATH } from "@/theme/constants";
import { preloadDefaultFonts } from "@/theme/preload-fonts";
import "@/theme/fonts";
import "./globals.css";

const SITE_NAME = "Truth or Dare";
const SITE_DESCRIPTION = "A free, real-time multiplayer Truth or Dare party game. No sign-up: pick a nickname and play with friends, in the same room or anywhere.";

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.siteUrl),
  title: { default: `${SITE_NAME}: free online party game`, template: `%s · ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: { type: "website", siteName: SITE_NAME, title: SITE_NAME, description: SITE_DESCRIPTION },
  twitter: { card: "summary_large_image", title: SITE_NAME, description: SITE_DESCRIPTION },
};

/** `cover` lets the page use the whole screen on phones with a notch; the wrapper below pads the safe areas back in. */
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  preloadDefaultFonts();
  return (
    // The pre-paint script sets the theme attributes before React runs, so they differ from the server HTML on purpose.
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Deliberately synchronous: it must run before first paint so the saved theme never flashes. */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script src={THEME_INIT_SCRIPT_PATH} />
      </head>
      <body className="min-h-dvh antialiased">
        <PrefsEffects />
        <ThemeBackdrop />
        <BubbleField />
        <div className="relative z-10 flex min-h-dvh flex-col pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]">
          <SiteHeader />
          <div className="flex-1">{children}</div>
          <SiteFooter />
        </div>
      </body>
    </html>
  );
}
