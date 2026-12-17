import type { Metadata } from "next";
import { Suspense } from "react";
import { JoinFlow } from "@/features/entry/JoinFlow";

export const metadata: Metadata = {
  title: "Join a room",
  description: "Enter your friends' room code to join their Truth or Dare game. No account needed.",
  // Invite links are private to the people who were sent them.
  robots: { index: false, follow: false },
};

export default function JoinPage() {
  return (
    <main className="px-4 py-6 sm:py-10">
      <Suspense fallback={null}>
        <JoinFlow />
      </Suspense>
    </main>
  );
}
