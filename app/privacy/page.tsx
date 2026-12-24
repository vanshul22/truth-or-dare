import type { Metadata } from "next";
import Link from "next/link";
import { DocPage, DocSection } from "@/components/DocPage";
import { ROUTES } from "@/features/entry/constants";
import { CONTACT_EMAIL, CONTACT_HREF } from "@/components/SiteFooter";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What Truth or Dare keeps about you (very little), where it is stored and when it is deleted.",
  alternates: { canonical: ROUTES.PRIVACY },
};

export default function PrivacyPage() {
  return (
    <DocPage title="Privacy" intro="We built this game to need almost nothing from you. Here is everything it keeps, in plain words. Last updated 24 December 2026.">
      <DocSection title="What we don't do">
        <ul>
          <li>There are no accounts, passwords or email addresses.</li>
          <li>There are no ads, no analytics services and no tracking cookies.</li>
          <li>We don&apos;t sell or share data, and we don&apos;t keep chat or game history.</li>
          <li>The only thing we count over time is how much the game is used (see &quot;Plain counts&quot; below). Those counts never contain words, names or room codes.</li>
          <li>We don&apos;t send you messages and we don&apos;t build a profile of you.</li>
        </ul>
      </DocSection>

      <DocSection title="What the game keeps while a room exists">
        <ul>
          <li>
            <strong>Your nickname</strong> and your seat, scores and turns, held on the game server for as long as the room is open.
          </li>
          <li>
            <strong>A picture, if you choose one:</strong> a preset avatar, and a small photo only if the host switched photos on and you picked one yourself. The photo is shrunk on your device, shown to the people in the room and deleted when you remove it or when the room closes.
          </li>
          <li>
            <strong>Chat messages and reactions</strong> are passed to the people in the room and held in the room&apos;s memory only (the last 50 messages, never saved to storage). They disappear when the room closes.
          </li>
          <li>
            <strong>Your answer to a truth</strong>, if you send one: what you typed or picked is shown to everyone in the room. Only the latest answer is kept, the next turn replaces it, and it is deleted when
            the room closes.
          </li>
          <li>
            <strong>The host&apos;s own questions</strong>, if the host chooses &quot;Our own&quot; and types some: they are kept in the room&apos;s own storage only, shown to nobody but the host until one is asked, and deleted when the room closes. They are never copied to a database or a log.
          </li>
          <li>
            <strong>A question a player types</strong> for the picked player: everyone in the room sees it with the asker&apos;s nickname, and it is gone when the turn ends (an answered one stays on screen until the next turn ends).
          </li>
          <li>
            <strong>Plain counts</strong>, kept for 90 days so the owner can see how the game is used: how many rooms, players and games there were each day, how many chat messages and reactions were sent, and how often each emoji was used. They are numbers only. The words of a message, nicknames, answers and room codes are never part of them, and no number points at a person.
          </li>
          <li>
            <strong>A secret seat key</strong> that lets your browser come back after a refresh or a lost connection. The server keeps only a scrambled (hashed) copy.
          </li>
          <li>
            <strong>A random browser ID</strong> that stops one browser from taking two seats in the same room. It isn&apos;t a fingerprint, it is random, and the server keeps only a hashed copy.
          </li>
        </ul>
        <p>
          A room is deleted automatically: after 30 minutes with no activity, 10 minutes after the last person disconnects, 15 minutes after a game ends, and at the very latest 12 hours after it was
          created.
        </p>
      </DocSection>

      <DocSection title="Playing with a bot">
        <p>
          A bot is a computer player and says so if asked. To word its replies, the latest chat messages, the question on the card and the answer to it may be sent to Cloudflare&apos;s AI service (the same company that runs our
          game server). We do not send room codes, and we swap players&apos; nicknames for the word &quot;friend&quot; first, though a name written some other way can slip through. Cloudflare says it does not keep this content or train on it. Rooms without a bot send nothing to it.
        </p>
      </DocSection>

      <DocSection title="Open rooms (playing with strangers)">
        <p>A room is private unless its host chooses to open it. An open room works differently:</p>
        <ul>
          <li>While it waits to start and has a free seat, it is listed for anyone on the site: the host&apos;s nickname, the deck, the number of turns, the number of players and seats, and the room code. Nothing else.</li>
          <li>Open rooms are for adults. The host and everyone who joins confirm they are 18 or older, which is a self-declaration that we cannot check.</li>
          <li>Open rooms never use 18+ prompts and never allow photos. Chat starts switched off.</li>
          <li>If the host approves people one by one, they see the nickname of anyone asking. A request that is not answered is dropped after three minutes.</li>
          <li>A host can block someone. The room remembers a hashed copy of that browser&apos;s random ID until it closes. This is a best effort: a different browser gets round it.</li>
          <li>There is no way yet to report a player to us privately. Leave the room if something feels wrong, and don&apos;t share personal details with strangers.</li>
        </ul>
      </DocSection>

      <DocSection title="What stays on your device">
        <p>
          Your look and sound choices, your last nickname, your last game setup and your seat keys are saved in your browser&apos;s local storage. They are never sent anywhere except the seat key and
          browser ID, which prove who you are to the room. Clearing your site data erases all of it.
        </p>
      </DocSection>

      <DocSection title="Who hosts it">
        <p>
          The website is served by Vercel and the game server runs on Cloudflare. Like any web host, they process requests and may keep standard technical logs, which can include IP addresses, for a
          short time (Cloudflare&apos;s request logs are kept for about a week). The game itself does not store IP addresses. A temporary counter in the server&apos;s memory uses them to slow down abuse and
          is not written anywhere.
        </p>
      </DocSection>

      <DocSection title="Age and 18+ content">
        <p>
          Adult prompts appear only in rooms created as 18+, and everyone in those rooms confirms they are 18 or older. That is a self-declaration, not age verification, so please use judgement about who
          you invite. See the <Link href={ROUTES.RULES} className="font-semibold text-primary underline underline-offset-4">rules</Link>.
        </p>
      </DocSection>

      <DocSection title="Your choices under India's data protection law">
        <p>
          This game is designed to process as little personal data as possible, under India&apos;s Digital Personal Data Protection Act, 2023. What you give us, you give by choice: a nickname to take a seat, a photo only if you pick one.
          You can stop at any time by leaving the room, and you can remove your photo yourself. When a room closes, everything held for it is erased, so there is nothing left to correct, download or delete afterwards.
        </p>
        <p>
          <strong>Children.</strong> The law treats anyone under 18 as a child and asks for a parent&apos;s or guardian&apos;s consent. We cannot check anyone&apos;s age. If you are under 18, please play only with a parent or guardian who agrees, and do not add a photo
          without their permission. Parents and guardians can ask us to remove anything about a child through the contact below. We never show ads to anyone and never track anyone&apos;s behaviour.
        </p>
        <p>
          <strong>Where data is processed.</strong> The website and the game server run on Vercel and Cloudflare, which operate in many countries, so data you send during a game may be processed outside India while the room is open.
        </p>
      </DocSection>

      <DocSection title="Questions or problems">
        <p>
          Contact me at{" "}
          <a href={CONTACT_HREF} className="font-semibold break-all text-primary underline underline-offset-4">
            {CONTACT_EMAIL}
          </a>
          .
        </p>
      </DocSection>
    </DocPage>
  );
}
