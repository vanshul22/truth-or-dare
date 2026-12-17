import type { Metadata } from "next";
import { CreateWizard } from "@/features/entry/CreateWizard";

export const metadata: Metadata = {
  title: "Create a room",
  description: "Start a free Truth or Dare room in under a minute: pick a mode, a deck and a nickname, then share the code.",
  alternates: { canonical: "/create" },
};

export default function CreatePage() {
  return (
    <main className="px-4 py-6 sm:py-10">
      <CreateWizard />
    </main>
  );
}
