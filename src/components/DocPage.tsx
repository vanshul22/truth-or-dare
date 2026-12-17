import type { ReactNode } from "react";

/** A readable single column for the rules and the privacy notice. */
export function DocPage({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  return (
    <main className="mx-auto grid max-w-3xl gap-8 px-4 py-6 sm:py-10">
      <header className="grid gap-2">
        <h1 className="hero-title font-display text-4xl font-extrabold tracking-tight sm:text-5xl">{title}</h1>
        {intro ? <p className="text-lg text-muted">{intro}</p> : null}
      </header>
      {children}
    </main>
  );
}

export function DocSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card grid gap-3 p-5 sm:p-6">
      <h2 className="font-display text-2xl font-bold">{title}</h2>
      <div className="grid gap-3 leading-relaxed [&_li]:ml-5 [&_li]:list-disc [&_strong]:font-bold [&_ul]:grid [&_ul]:gap-1.5">{children}</div>
    </section>
  );
}
