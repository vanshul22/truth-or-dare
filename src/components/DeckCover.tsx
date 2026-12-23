import { DECK_ICON } from "@/icons/icons";
import { DECK_ID, type DeckId } from "../../shared/game/enums";
import { DECKS } from "../../shared/game/decks";
import { AdultBadge } from "./ui/Chips";
import { Icon } from "./ui/Icon";

/**
 * The row of decks: two across on a phone, three from tablet width. It wraps and centres instead of using a
 * grid, so a last row that is not full sits in the middle, however many decks there are.
 */
export const DECK_ROW = "flex flex-wrap justify-center gap-3 sm:gap-4";
export const DECK_CELL = "w-[calc((100%-0.75rem)/2)] sm:w-[calc((100%-2rem)/3)]";

type Accent = { fill: string; ink: string };
const TRUTH: Accent = { fill: "bg-truth", ink: "text-on-truth" };
const DARE: Accent = { fill: "bg-dare", ink: "text-on-dare" };
const PRIMARY: Accent = { fill: "bg-primary", ink: "text-on-primary" };

const ACCENT: Readonly<Record<DeckId, Accent>> = {
  [DECK_ID.FRIENDS_NORMAL]: TRUTH,
  [DECK_ID.FRIENDS_BOLD]: DARE,
  [DECK_ID.COUPLES_LOVE]: DARE,
  [DECK_ID.COUPLES_BOLD]: PRIMARY,
  [DECK_ID.OPPOSITE_GENDER_FRIENDS]: PRIMARY,
  [DECK_ID.GROUP_NORMAL]: TRUTH,
  [DECK_ID.GROUP_BOLD]: DARE,
  [DECK_ID.ICEBREAKERS]: PRIMARY,
  [DECK_ID.OFFICE_MATES]: TRUTH,
  [DECK_ID.GETTING_TO_KNOW]: DARE,
};

/** A deck's cover: its accent colour, a big icon and a few soft shapes. Decorative, so the label does the talking. */
export function DeckCover({ deck, showAdultBadge = false }: { deck: DeckId; showAdultBadge?: boolean }) {
  const accent = ACCENT[deck];
  const info = DECKS[deck];
  return (
    <div className={`card relative isolate flex aspect-[4/3] flex-col justify-end overflow-hidden p-3 sm:aspect-[3/2] sm:p-4 ${accent.fill} ${accent.ink}`}>
      <span className="absolute -top-8 -right-8 size-32 rounded-full bg-white/20" aria-hidden="true" />
      <span className="absolute bottom-6 left-24 hidden size-14 rounded-full bg-black/10 sm:block" aria-hidden="true" />
      <span className="absolute top-3 left-3 sm:top-4 sm:left-5" aria-hidden="true">
        <Icon icon={DECK_ICON[deck]} className="size-7 sm:size-11" />
      </span>
      {showAdultBadge && (info.adultOnly || info.hasAdultPool) ? <AdultBadge className="absolute top-4 right-4 border-border!" /> : null}
      <span className="snug-title font-display text-base leading-tight font-bold sm:text-lg">{info.label}</span>
    </div>
  );
}
