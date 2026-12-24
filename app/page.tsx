import type { Metadata } from "next";
import Link from "next/link";
import { DECK_CELL, DECK_ROW, DeckCover } from "@/components/DeckCover";
import { Icon } from "@/components/ui/Icon";
import { DECK_BLURB } from "@/features/entry/copy";
import { createHref, ROUTES } from "@/features/entry/constants";
import { QuickBot } from "@/features/entry/QuickBot";
import { QuickJoin } from "@/features/entry/QuickJoin";
import { ResumeBanner } from "@/features/entry/ResumeBanner";
import { ICON, MODE_ICON, SPINNER_ICON } from "@/icons/icons";
import { HeroBottle } from "@/illustrations/HeroBottle";
import { DECKS } from "../shared/game/decks";
import { DECK_IDS, ROOM_MODE } from "../shared/game/enums";

export const metadata: Metadata = { alternates: { canonical: ROUTES.HOME } };

const STEPS = [
  { icon: MODE_ICON[ROOM_MODE.REMOTE], title: "Make a room", body: "Pick local or remote, a deck and a nickname. You get a 6-letter code and a link." },
  { icon: SPINNER_ICON.bottle, title: "Spin", body: "The server picks who's next, so it's fair and every screen shows the same spin." },
  { icon: ICON.TRUTH, title: "Truth or dare", body: "Answer honestly or take the dare. Don't want to? Use one of your passes, no questions asked." },
] as const;

const PROMISES = [
  { icon: ICON.SHIELD, title: "Made for friends", body: "Rooms are all-ages by default. Every player gets passes for what they'd rather not answer." },
  { icon: ICON.KEY, title: "No sign-up", body: "No account, no email, no ads. A nickname is all you need." },
  { icon: ICON.PASS, title: "Always a way out", body: "Pass without giving a reason; the host sets how many passes each player gets, and can pause or end a game at any time." },
] as const;

const LINK_PRIMARY = "btn btn-primary inline-flex min-h-12 items-center gap-2 bg-primary px-6 text-lg font-bold text-on-primary";
const LINK_SECONDARY = "btn inline-flex min-h-12 items-center gap-2 border border-border bg-surface px-6 text-lg font-bold";

const LINK_CARD = "card motion-lift grid content-start gap-2 p-5 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-primary";

const structuredData = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Truth or Dare",
  applicationCategory: "GameApplication",
  operatingSystem: "Any modern web browser",
  description: "A free, real-time multiplayer Truth or Dare party game. No sign-up needed.",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
};

export default function HomePage() {
  return (
    <main className="mx-auto grid max-w-5xl gap-20 px-4 pt-4 pb-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />

      <section className="grid items-center justify-items-center gap-6 text-center">
        {/* A second way to the button below, for people who tap the picture; keyboards and screen readers use the button. */}
        <Link href={ROUTES.CREATE} tabIndex={-1} aria-hidden="true" className="flex w-full justify-center">
          <HeroBottle className="max-w-sm sm:max-w-md" />
        </Link>
        <h1 className="hero-title font-display text-5xl font-extrabold tracking-tight sm:text-7xl">Truth or Dare</h1>
        <p className="max-w-xl text-lg text-muted sm:text-xl">The party game for friends in the same room or across the world. Free, with no sign-up.</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href={ROUTES.CREATE} className={LINK_PRIMARY}>
            <Icon icon={ICON.DOOR} size={24} /> Create a room
          </Link>
          <Link href={ROUTES.JOIN} className={LINK_SECONDARY}>
            <Icon icon={ICON.KEY} size={24} /> Join with a code
          </Link>
        </div>
        <ResumeBanner />
        <QuickBot />
        <QuickJoin />
      </section>

      <section aria-labelledby="how-title" className="grid gap-6">
        <h2 id="how-title" className="font-display text-3xl font-extrabold">
          How it works
        </h2>
        <ol className="grid gap-4 sm:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.title} className="grid">
              <Link href={ROUTES.CREATE} className={LINK_CARD}>
              <span className="flex items-center gap-3">
                <span className="grid size-11 place-items-center rounded-full bg-primary text-on-primary">
                  <Icon icon={step.icon} size={24} />
                </span>
                <span className="text-sm font-bold text-muted">Step {index + 1}</span>
              </span>
              <h3 className="font-display text-xl font-bold">{step.title}</h3>
              <p className="text-muted">{step.body}</p>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="decks-title" className="grid gap-6">
        <div className="grid gap-1">
          <h2 id="decks-title" className="font-display text-3xl font-extrabold">
            Decks for every kind of night
          </h2>
          <p className="text-muted">Tap a deck to make a room with it. From easy icebreakers to dares you&apos;ll talk about for weeks.</p>
        </div>
        <ul className={DECK_ROW}>
          {DECK_IDS.filter((deck) => !DECKS[deck].adultOnly).map((deck) => (
            <li key={deck} className={`${DECK_CELL} grid`}>
              <Link href={createHref(deck)} className="motion-lift grid content-start gap-2 rounded-card focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-primary">
                <DeckCover deck={deck} />
                <p className="text-sm text-muted">{DECK_BLURB[deck]}</p>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="promise-title" className="grid gap-6">
        <h2 id="promise-title" className="font-display text-3xl font-extrabold">
          Made to be fair, and kind
        </h2>
        <ul className="grid gap-4 sm:grid-cols-3">
          {PROMISES.map((promise) => (
            <li key={promise.title} className="card grid content-start gap-2 p-5">
              <Icon icon={promise.icon} size={32} className="text-primary" />
              <h3 className="font-display text-xl font-bold">{promise.title}</h3>
              <p className="text-muted">{promise.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="card grid justify-items-center gap-4 p-8 text-center">
        <h2 className="font-display text-3xl font-extrabold">Ready when you are</h2>
        <p className="max-w-prose text-muted">Rooms take about a minute to set up. Read the short rules first if you like.</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href={ROUTES.CREATE} className={LINK_PRIMARY}>
            Create a room
          </Link>
          <Link href={ROUTES.RULES} className={LINK_SECONDARY}>
            How to play
          </Link>
        </div>
      </section>
    </main>
  );
}
