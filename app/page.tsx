import Link from "next/link";
import { HeroBottle } from "@/illustrations/HeroBottle";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col items-center justify-center gap-6 px-4 py-10 text-center">
      <HeroBottle className="max-w-md" />
      <h1 className="font-display text-5xl font-extrabold tracking-tight sm:text-6xl">Truth or Dare</h1>
      <p className="text-lg text-muted">Every spin brings a new surprise. The game is under construction.</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link href="/design" className="btn btn-primary inline-flex min-h-11 items-center bg-primary px-5 font-semibold text-on-primary">
          Look and feel
        </Link>
        <Link href="/status" className="btn inline-flex min-h-11 items-center border border-border bg-surface px-5 font-semibold">
          System status
        </Link>
      </div>
    </main>
  );
}
