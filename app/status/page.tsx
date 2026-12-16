import type { Metadata } from "next";
import { StatusCheck } from "@/features/status/StatusCheck";

export const metadata: Metadata = {
  title: "System status",
  robots: { index: false, follow: false },
};

export default function StatusPage() {
  return (
    <main className="mx-auto min-h-dvh max-w-2xl px-4 py-12">
      <h1 className="mb-2 text-3xl font-bold">System status</h1>
      <p className="mb-6 opacity-80">Checks that this site can reach the realtime server. Nothing runs until you press the button.</p>
      <StatusCheck />
    </main>
  );
}
