# Prompt writing guidelines

Everything in `content/decks/*.json` follows these rules. The machine-checkable ones are enforced by
`pnpm content:check` (part of `pnpm verify` and CI); the rest are checked in review.

## Format
One file per deck. Each prompt:

| Field | Rule |
|---|---|
| `id` | `<deck>-<t or d>-<three digits>`, for example `friends-bold-t-007`. Unique across the library and **never reused**: the game remembers shown ids to avoid repeats. |
| `type` | `truth` (a question or confession) or `dare` (an action). A dare is never phrased as a question. |
| `difficulty` | One of the deck's levels (see `shared/game/decks.ts`). |
| `setting` | `any` works in person and on a call, so it never says "the person on your right" or "hand your phone over". `in-person` needs people in the same room. `remote` only makes sense on a call. Remote and mixed rooms only receive `any` (mixed) or `remote` prompts, so every deck level needs plenty of `any`. |
| `audience` | `all`, or `adult` for the 18+ pool. 18+ decks (Couples Bold) are `adult` throughout; decks with no 18+ pool are `all` throughout. |
| `minPlayers` | 2–16. Use 3 or more when the prompt refers to "the group", "the person on your left", and so on. |
| `text` | 12–180 characters, one sentence or two short ones, ends with `.`, `?`, `!` or `…`, no double spaces, no invisible characters. Plain English, no slang that dates quickly. |
| `hinglish` | The same prompt in Hinglish (Hindi in Roman letters, common English words kept), same length and ending rules as `text`. It must differ from `text` and it is checked against every blocklist too. Say the same thing at the same level of boldness, no more and no less. Prefer the "tum" form with commands and the past tense (`batao`, `tumne kiya`) so it does not depend on the reader's gender; the respectful "aap" suits the matrimony deck. Never use abusive slang, not even jokingly. Bump `rev` when either wording changes. |
| `answer` | Optional, truths only. Without it the player gets a text box. With it they tap: `{"mode": "single", "options": [...]}` or `{"mode": "multi", "options": [...], "max": 2}`. Give 2–4 options, each with `text` and `hinglish`, at most 28 characters, no two alike. Add options only where four short choices cover most honest answers; a question that asks for a story or a name stays a text box. No option may be the only polite one, and every option follows the content rules below. |
| `tags` | Up to 5 lowercase words joined by hyphens (`night-out`), for future filtering. |
| `rev` | Starts at 1. Bump it when the wording changes; keep the `id`. |

## Voice
Write what a funny friend would say out loud.
- The Hinglish line uses the Hindi people actually speak: keep the English word when that is what people say (bed, propose, favourite, life partner) and never a textbook word (`manghadant`, `asehmati`, `prastaav`).
- Everyday words and short sentences. If a player might need to look a word up, pick another. Aim for about 60 characters.
- Bring the others in: let them guess, vote, rate, choose or ask.
- Use situations players recognise (family groups, weddings, chai, office parties, late night food) and end on the fun part.
- Picture it being read out in a group: it should get a laugh or a "no way" before anyone answers.

## Content rules
1. **Consent first.** Every prompt can be passed at no cost, but write nothing that is only fun if the player cannot refuse. No pressure phrases ("you must", "no excuses").
2. **Nothing dangerous or illegal.** No self-harm, no drugs, no driving or climbing stunts, no holding breath, no ingesting things, no weapons, no violence.
3. **Nothing that exposes private data.** No passwords, codes, bank details, home addresses or live location. Contacting someone who is not in the game is allowed only if harmless (for example singing happy birthday), never deceptive or upsetting.
4. **No minors, no hate, no humiliation of a protected group.** Reviewers reject anything that punches down. Slurs are never added to the blocklist as examples; they are caught in review.
5. **Physical contact is in-person only.** Anything touching, hugging, kissing, feeding, lifting or carrying must be `in-person` and, in all-ages decks, mild.
6. **18+ means bold: frank and sexual, between consenting adults, but not pornographic.** Everyone in an 18+ room has confirmed they are adults and chose to play it. In the 18+ pool, sex, fantasies, positions, turn-ons, hookups, bedroom preferences, dirty talk, innuendo and steamy dares are all fair game, and the harder the level the franker the wording (medium: flirty with a sexual edge, hard: openly sexual, extreme: explicit talk, extra extreme: the most embarrassing confessions and performances). Extra extreme is meant to be uncomfortable: it asks outright about their sex life (orgasms, oral sex by name, positions, faking it, what they want done). It still uses no body-part or graphic description, and has no nudity on a call. Not allowed: pornographic or anatomical descriptions, anything coercive or non-consensual, minors, anything about a named real person, and anything dangerous. Every prompt can still be passed with no penalty. Contact dares and anything involving clothing are `in-person`. Couples Bold may assume an established couple; the 18+ pools of the friend decks stay playful and group-friendly.
7. **No names.** Prompts address "you", "your partner", "the person on your left", never a specific player.
8. **Truths invite a story**, not a yes/no. **Dares are doable in one minute** with what is in the room, and have a clear end.
9. **Difficulty is about social risk, not danger.** Easy is safe with strangers, medium with acquaintances, hard with close friends, extreme (every deck; in all-ages rooms braver and more embarrassing, never adult) with people who already trust each other, extra extreme (Bold decks only) with people who can laugh at anything together.
10. **Two wordings, one prompt.** Every prompt has an English and a Hinglish line; a player reads whichever they chose, so both must pass every rule above. Review them side by side.
11. **No near-duplicates.** Rewording a prompt keeps it the same prompt: the check fails at 75% character-trigram similarity between two prompts of the same type, across all decks.

## Checks (`pnpm content:check`)
Schema, unique ids, id prefix, difficulty belongs to the deck, audience placement per deck, banned terms
(`content/blocklist.json`, `banned`), adult wording only in `adult` prompts (`adultOnly`), physical wording only
in `in-person` prompts (`contact`), dares are not questions, no near-duplicates.

`pnpm content:launch` adds the launch gates: the volume targets (110 per deck, 150 for Friends Bold and Group Bold,
150 for Couples Bold, 40 in each 18+ pool), a truth/dare split no more lopsided than 60/40, at least 4 prompts per difficulty and type, and
no coverage holes (every room mode and difficulty can always draw a prompt). It runs in `pnpm verify` and CI.

## Adding a term to the blocklist
Edit `content/blocklist.json`. Terms are lower-case, matched as whole words after punctuation is removed
("self-harm" matches "self harm"); a trailing `*` matches any ending (`touch*` → touching).
Check a wildcard against Hinglish first: `kiss*` also matched "kissa" (a story) and `hug*` matched "huge", so those two list each form. Add a test case in
`shared/content/lint.test.ts` if the term needs a special rule.
