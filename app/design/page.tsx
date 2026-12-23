import type { Metadata } from "next";
import Link from "next/link";
import { DeckCover } from "@/components/DeckCover";
import { PreferencesPanel } from "@/components/PreferencesPanel";
import { Button, BUTTON_VARIANT } from "@/components/ui/Button";
import { AdultBadge, DareChip, TruthChip } from "@/components/ui/Chips";
import { Icon } from "@/components/ui/Icon";
import { DECK_ICON, ICON, SPINNER_ICON } from "@/icons/icons";
import { EmptyLobby } from "@/illustrations/EmptyLobby";
import { HeroBottle } from "@/illustrations/HeroBottle";
import { RoomNotFound } from "@/illustrations/RoomNotFound";
import { HTML_ATTRIBUTE, THEMES } from "@/theme/constants";
import { THEME_DEFINITIONS } from "@/theme/themes";
import { DECK_IDS } from "../../shared/game/enums";

export const metadata: Metadata = {
  title: "Look and feel",
  description: "Themes, preferences, icons and illustrations for Truth or Dare.",
  robots: { index: false },
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4">
      <h2 className="font-display text-2xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

/** A miniature lobby drawn in one theme, whatever theme the page itself uses. */
function ThemeSample({ theme }: { theme: (typeof THEMES)[number] }) {
  const definition = THEME_DEFINITIONS[theme];
  return (
    <div {...{ [HTML_ATTRIBUTE.THEME]: theme }} className="theme-scope card p-4">
      <p className="font-display text-xl font-bold">{definition.label}</p>
      <p className="mb-3 text-sm text-muted">{definition.feel}</p>
      <div className="mb-3 flex flex-wrap gap-2">
        <TruthChip />
        <DareChip />
        <AdultBadge />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button>Spin</Button>
        <Button variant={BUTTON_VARIANT.SECONDARY}>Pass</Button>
      </div>
    </div>
  );
}

export default function DesignPage() {
  return (
    <main className="mx-auto grid max-w-5xl gap-12 px-4 py-10">
      <header className="grid gap-2">
        <Link href="/" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline">
          ← Back
        </Link>
        <h1 className="hero-title font-display text-5xl font-extrabold tracking-tight">Look and feel</h1>
        <p className="max-w-prose text-muted">Seven themes in light and dark. Your choices are saved on this device only and apply across every open tab.</p>
      </header>

      <Section title="My preferences">
        <div className="card p-5 sm:p-6">
          <PreferencesPanel />
        </div>
      </Section>

      <Section title="Every theme at a glance">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {THEMES.map((theme) => (
            <ThemeSample key={theme} theme={theme} />
          ))}
        </div>
      </Section>

      <Section title="Buttons and chips">
        <div className="card flex flex-wrap items-center gap-3 p-5">
          <Button>Primary</Button>
          <Button variant={BUTTON_VARIANT.SECONDARY}>Secondary</Button>
          <Button variant={BUTTON_VARIANT.GHOST}>Ghost</Button>
          <Button variant={BUTTON_VARIANT.TRUTH} icon={<Icon icon={ICON.TRUTH} />}>
            Truth
          </Button>
          <Button variant={BUTTON_VARIANT.DARE} icon={<Icon icon={ICON.DARE} />}>
            Dare
          </Button>
          <Button disabled>Disabled</Button>
        </div>
      </Section>

      <Section title="Decks">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {DECK_IDS.map((deck) => (
            <DeckCover key={deck} deck={deck} showAdultBadge />
          ))}
        </div>
      </Section>

      <Section title="Illustrations">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="card p-4">
            <HeroBottle />
          </div>
          <div className="card p-4">
            <EmptyLobby />
          </div>
          <div className="card p-4">
            <RoomNotFound />
          </div>
        </div>
      </Section>

      <Section title="Icons">
        <div className="card grid grid-cols-3 gap-4 p-5 sm:grid-cols-5 lg:grid-cols-8">
          {[
            ...Object.entries(ICON).map(([name, glyph]) => ({ name, glyph })),
            ...Object.entries(SPINNER_ICON).map(([name, glyph]) => ({ name: `SPINNER ${name}`, glyph })),
            ...DECK_IDS.map((deck) => ({ name: deck, glyph: DECK_ICON[deck] })),
          ].map(({ name, glyph }) => (
            <div key={name} className="flex flex-col items-center gap-2 text-center">
              <Icon icon={glyph} size={32} />
              <span className="text-xs break-all text-muted">{name}</span>
            </div>
          ))}
        </div>
      </Section>
    </main>
  );
}
