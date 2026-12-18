import type { Metadata } from "next";
import { Suspense } from "react";
import { RoomPage as RoomScreen } from "@/features/room/RoomPage";

export const metadata: Metadata = {
  title: "Your room",
  robots: { index: false, follow: false },
};

export default function RoomPage() {
  return (
    <main>
      <Suspense fallback={null}>
        <RoomScreen />
      </Suspense>
    </main>
  );
}
