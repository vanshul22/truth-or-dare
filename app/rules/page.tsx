import type { Metadata } from "next";
import Link from "next/link";
import { DocPage, DocSection } from "@/components/DocPage";
import { ROUTES } from "@/features/entry/constants";

export const metadata: Metadata = {
  title: "How to play Truth or Dare",
  description: "The rules of our online Truth or Dare: how a turn works, what Pass, Skip and Re-spin do, and how 18+ rooms work.",
  alternates: { canonical: ROUTES.RULES },
};

export default function RulesPage() {
  return (
    <DocPage title="How to play" intro="Truth or Dare is simple. Here is how a game works in this app, and the few rules that keep it fun for everyone.">
      <DocSection title="Starting a game">
        <p>
          One person <Link href={ROUTES.CREATE} className="font-semibold text-primary underline underline-offset-4">creates a room</Link> and becomes the host. Everyone else{" "}
          <Link href={ROUTES.JOIN} className="font-semibold text-primary underline underline-offset-4">joins with the 6-letter code</Link> or the invite link. You need at least two players.
        </p>
        <ul>
          <li>
            <strong>Remote:</strong> everybody plays on their own phone or laptop, wherever they are.
          </li>
          <li>
            <strong>Local group:</strong> everybody is around one screen. The host adds the players and runs the game from that device.
          </li>
        </ul>
      </DocSection>

      <DocSection title="A turn">
        <ol className="grid gap-1.5 [&_li]:ml-5 [&_li]:list-decimal">
          <li>The host (or the current player, if the host allows it) spins. The server picks who is next, so nobody can rig it.</li>
          <li>The chosen player picks Truth or Dare, unless the host limited the game to one of them.</li>
          <li>The prompt appears on every screen. The player answers it or does it.</li>
          <li>Before that, another player may swap the card for a question of their own: once per turn, and it cannot be changed. The host can switch this off; public rooms start with it off.</li>
          <li>Press Done, or use one of the options below, and the next turn begins.</li>
        </ol>
      </DocSection>

      <DocSection title="Done, Pass, Skip and Re-spin">
        <ul>
          <li>
            <strong>Done:</strong> you answered the truth or completed the dare.
          </li>
          <li>
            <strong>Pass:</strong> you would rather not. No reason needed. Each player gets a number of passes for the whole game, set by the host.
          </li>
          <li>
            <strong>Skip:</strong> swap the prompt for another of the same kind. The host decides how many skips each player gets for the whole game.
          </li>
          <li>
            <strong>Re-spin:</strong> the host can spin again before the prompt is shown, if re-spins are switched on (they are off to start with).
          </li>
          <li>
            <strong>Away:</strong> if the chosen player is offline for a minute, or the host says so, their turn is marked absent and the game moves on.
          </li>
        </ul>
      </DocSection>

      <DocSection title="The host">
        <p>
          The host picks the deck and the settings, and can pause or end the game, remove a player or hand the role to someone else. If the host disconnects, the role passes to the player who joined
          earliest after a short wait.
        </p>
      </DocSection>

      <DocSection title="Decks and 18+ rooms">
        <p>There are several decks. Rooms are all-ages unless the host sets one up as 18+.</p>
        <ul>
          <li>Adult prompts are only used in 18+ rooms, and the Couples (Bold) deck can only be picked there.</li>
          <li>Everyone who joins an 18+ room has to confirm they are 18 or older. This is a self-declaration. We don&apos;t check anyone&apos;s age.</li>
          <li>The 18+ setting is fixed when the room is created. It can&apos;t be switched on or off later.</li>
        </ul>
      </DocSection>

      <DocSection title="House rules">
        <ul>
          <li>Be kind. Nobody should feel pressured, and passing is always fine.</li>
          <li>Don&apos;t do anything dangerous, illegal or that you would regret, whatever the prompt says.</li>
          <li>Only do dares that involve other people when they are happy to take part.</li>
          <li>Use a nickname you would be comfortable with everyone seeing.</li>
        </ul>
      </DocSection>
    </DocPage>
  );
}
