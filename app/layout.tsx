import type { Metadata } from "next";
import type { ReactNode } from "react";
import { publicEnv } from "@/config/env";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.siteUrl),
  title: "Truth or Dare",
  description: "A free, real-time multiplayer Truth or Dare party game. No sign-up: pick a nickname and play.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
