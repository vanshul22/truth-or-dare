import type { Metadata } from "next";
import { Suspense } from "react";
import { RoomView } from "@/features/entry/RoomView";

export const metadata: Metadata = {
  title: "Your room",
  robots: { index: false, follow: false },
};

export default function RoomPage() {
  return (
    <main className="px-4 py-6 sm:py-10">
      <Suspense fallback={null}>
        <RoomView />
      </Suspense>
    </main>
  );
}
