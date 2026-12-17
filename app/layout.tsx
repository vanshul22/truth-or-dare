import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { BubbleField } from "@/components/BubbleField";
import { ThemeBackdrop } from "@/components/ThemeBackdrop";
import { publicEnv } from "@/config/env";
import { PrefsEffects } from "@/prefs/PrefsEffects";
import { THEME_INIT_SCRIPT_PATH } from "@/theme/constants";
import "@/theme/fonts";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.siteUrl),
  title: "Truth or Dare",
  description: "A free, real-time multiplayer Truth or Dare party game. No sign-up: pick a nickname and play.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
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
        <div className="relative z-10">{children}</div>
      </body>
    </html>
  );
}
