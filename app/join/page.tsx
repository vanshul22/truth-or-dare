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
      <div className="mx-auto grid w-full max-w-xl gap-6">
        {/* Outside the Suspense boundary on purpose: the query string makes JoinFlow client-only, and a heading inside it would paint only after the script ran. */}
        <div className="grid gap-1">
          <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Join a room</h1>
          <p className="text-muted">Use the 6-character code or link from a host, or find a room that is looking for players. Then pick a nickname.</p>
        </div>
        <Suspense fallback={null}>
          <JoinFlow />
        </Suspense>
      </div>
    </main>
  );
}
