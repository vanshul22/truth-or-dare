import type { Metadata } from "next";
import { AdminStats } from "@/features/admin/AdminStats";

export const metadata: Metadata = {
  title: "Owner numbers",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <main className="mx-auto min-h-dvh max-w-4xl px-4 py-10">
      <h1 className="mb-2 font-display text-3xl font-extrabold">Owner numbers</h1>
      <p className="mb-6 text-muted">How many people played each day, and which emoji they use. Counts only; nobody&apos;s words or names.</p>
      <AdminStats />
    </main>
  );
}
