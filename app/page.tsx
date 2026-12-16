import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col items-center justify-center gap-6 px-4 text-center">
      <h1 className="text-5xl font-extrabold tracking-tight sm:text-6xl">Truth or Dare</h1>
      <p className="text-lg opacity-80">Every spin brings a new surprise. The game is under construction.</p>
      <Link href="/status" className="rounded-full border border-current px-5 py-2 text-sm font-medium">
        System status
      </Link>
    </main>
  );
}
