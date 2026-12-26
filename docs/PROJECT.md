# Truth or Dare — Project Document (master, v1.2)

> **This is the single source of truth for the project.** It is updated at the end of every milestone.
> For answering questions about the project (interviews, reviews), see [INTERVIEW_GUIDE.md](INTERVIEW_GUIDE.md).

## 0. Status
| Item | State |
|---|---|
| BRD | v1.0 frozen, plus amendments BRD-A1…A5 below |
| Architecture | **v1.2 approved on 2026-12-16** |
| Code, repository, dependencies | Public repo `vanshul22/truth-or-dare`; `main` is production |
| Environments | **One: production** (ADR-015). No staging, no preview deployments |
| Current milestone | **M9d open rooms** (a random-group join page). Next: M10 hardening |

| Milestone | Status | Tag |
|---|---|---|
| M0 Foundation | Done (heartbeat billing measured: free) | v0.0.0 |
| M1 Pure engine | Done: 255 tests, engine coverage 98.5% statements / 95.7% branches | v0.1.0 |
| M2 Room DO + persistence | Done: merged and deployed, 333 tests, production smoke test passed | v0.2.0 |
| M3a Content system | Done: schema, lint, near-duplicate check, balance and coverage gates | v0.3.0 |
| M3b Launch content (480 prompts) | Done: all seven decks, launch gates in CI, library served by the Worker, 388 tests; **owner review of wording pending** | v0.3.1 |
| M4 Design system | Done: 6 themes x light/dark, contrast gate, fonts, icon map, illustrations, preferences synced across tabs | v0.4.0 |
| M5 Entry flows | Done: landing, create wizard, join flow, rules, privacy, SEO; 563 tests, 27 real-browser checks, axe clean; **Lighthouse performance 86 vs the plan's 90 (documented)** | v0.5.0 |
| M6 Lobby, seats, tab guard | Done: realtime client, one-tab guard, lobby, seats, settings, mobile audit; 645 tests, 43 lobby and 27 entry real-browser checks, axe clean on room screens, 294 mobile visits clean | v0.6.0 |
| M7 Spinners | Done: bottle, pen and wheel in six theme skins, server-clock sync, three motion levels; 33 real-browser checks across three themes and motion settings; mobile audit 348 visits clean | v0.7.0 |
| M8 Turn loop | Done: choose truth or dare, prompt card, done/skip/pass, offline player skip, pause, host hand-over, reconnect mid-turn; 25 real-browser checks, mobile audit 372+ visits clean, axe clean | v0.8.0 |
| M8b Prompt timer | Done: optional per-prompt countdown (Off, 30, 60, 90 s, 2 min); the host decides at zero; Skip restarts the clock; a pause freezes it; 13 engine, 4 view and 6 math tests; 15 real-browser checks; mobile audit 408 visits clean; axe 228 checks clean | v0.8.1 |
| M8c Player pictures, Kasam oath | Done on its branch: 24 preset avatars, optional photos (96 px thumbnails, host switch, off by default), a strip showing who spins and who is picked, the oath dialog at game start, footer support link; 740+ tests, 16 real-browser checks for pictures | v0.8.2 |
| M8d Game rules and one-screen game | Done: skips are an allowance per player for the whole game (`skipsPerGame`); ending the game closes the room for every device (close code 4010); 18+ options only behind a private link parameter; a game screen that never scrolls and never changes height; mobile audit 414 visits clean, axe clean, 730 tests | v0.8.3 |
| M8e Chat and reactions | Done on its branch: memory-only chat (200 characters, last 50 messages, link and word filter, rate limits), eight emoji reactions that float up the screen, a host switch (on by default), per-player mute; 779 tests, 19 real-browser checks for chat, mobile audit and axe clean | v0.8.4 |
| M8f Game length, passes, results | Done on its branch: the host picks 5 to 50 turns in the lobby (locked once the game starts), the game ends by itself and shows results with a Share button, passes are an allowance per player (default 1), re-spins default to 0, no text selection, pointer and sparkle cursors, Go to home on missing-room screens; 784 tests, 16 real-browser checks for results | v0.8.5 |
| M8g More decks | Done on its branch: Icebreakers and Office mates, 9 decks and 600 prompts | v0.8.6 |
| M8h Interface fixes, matrimony deck, DPDP review | Done on its branch: locked settings disabled, sticky error, chat preview and quick replies, "Getting to know you" deck (10 decks, 660 prompts), privacy page updated | v0.8.7 |
| M8i Hinglish | Done on its branch: all 660 prompts in English and Hinglish, a language toggle above the question, a saved per-device language choice, Hinglish lint and Hindi blocklist terms; 800 tests, 28 turn checks | v0.8.8 |
| M8j Answer options | Done: the picked player answers a truth by typing or tapping options (46 option questions), everyone sees it, nothing outlives the room; four interface fixes | v0.8.9 |
| M8k Fresh prompts | Done: all 660 prompts rewritten in English and Hinglish, 53 with tap options, even counts in every level | v0.8.10 |
| M8l Easy to play | Done: pop-ups no longer cover the turn buttons and now expire, invite links go straight to the nickname, two deck cards per row on phones | v0.8.11 |
| M8m More prompts | Done: 50 more prompts in every deck (1,160 in all, English and Hinglish), 97 with tap options | v0.8.12 |
| M8n Extra extreme | Done: a fourth level in the three Bold decks, 18+ pools doubled to 40, 1,340 prompts in all | v0.8.13 |
| M8o Spinners and party | Done: arrow, rocket, mic and spoon spinners; a three second party tune when a game ends; vibration when picked and at the end | v0.8.14 |
| M9a Performance and polish | Done: Zod out of the browser again (with a guard test), join heading in the static page, deck grids in 3 columns on wide screens; Lighthouse 91 / 90 / 89 / 92 | v0.8.15 |
| M9b Own questions | Done: a Questions setting (ready-made decks or the host's own list); the list stays in the room only, host-only to see and edit | v0.8.16 |
| M9c Usage numbers | Done: daily counts of rooms, players, games, chat messages and emoji (counts only) kept 90 days, read on `/admin` or by `curl` with an owner token | v0.8.17 |
| M9 Results and polish | Partly done in M8f (results, share as text); the share card, sounds and polish remain | — |
| M9e Easier setup | Done: own questions work mid-game, "i" buttons on settings, deck cards open create, clearer two-tap buttons, one contact address | v0.9.1 |
| M9f Ask your own | Done: any player but the picked one can replace the card with their own question, once per turn | v0.9.2 |
| M9g Start sound | Done: a one-second call on every phone when a game starts; follows each person's Sound and Volume settings | v0.9.3 |
| M9h Shared-phone fix | Done: on one shared phone a second, dead Answer button appeared and the answer box stayed open, because the Answer and Ask boxes had the same React key | v0.9.4 |
| M9i Polish and hardening | Done: Enter moves the create wizard on; buttons line up with their boxes; square-cornered text areas; ten opening swears; an extreme level in every deck (1524 cards); security headers (vercel.json) and a per-address limit on room lookups and photos; results in two columns on wide screens and without the last answer; a shared phone buzzes for whoever is picked | v0.9.5 |
| M9j Chat pop-up and past/future cards | Done: the chat opens by itself for a new message (not over another box or while typing; can be switched off); 42 more past and future cards in Getting to know you (1566 cards) | v0.9.6 |
| M11 Play with a bot | Done: "Play with a bot" on the home page and "Add a bot" in the lobby (up to two, clearly named Bot). It spins, chooses, answers, chats, teases, praises and reacts from written lines; no AI service, no cost | v0.9.9 |
| M11b Bot AI wording | Done: Cloudflare Workers AI (free daily allowance) words the bot's typed answers, chat replies and some praise. Moves stay scripted. A written line is used if the AI is off (`BOT_AI_ENABLED`), slow, over quota or says something blocked. No room codes are sent, and nicknames are swapped out first | v0.9.10 |
| M9m Ask your own, easier | Done: while someone types a question the picked player's buttons and the timer wait (at most 45 s, once a turn, enforced by the server); typed words are never lost; the button names the player; tap-to-fill openings | v0.9.11 |
| Phone app A0 | Done: Expo app in `mobile/` that reaches the live server, checked on a real Android phone | v0.9.12 |
| Phone app A1 | Done: create, join, lobby and bot, sharing rooms with the website. Not yet checked on a phone | v0.9.13 |
| Phone app A2 | Done: start, oath, spinner, truth or dare, answers, own questions, timer, pause, English or Hinglish, results and play again. Turns played in a temporary browser build; not yet checked on a phone | v0.9.14 |
| Phone app A3 | Done: chat with mute and quick replies, reactions, avatars and photos (shrunk on the phone), host switches for chat and photos, open rooms with join requests. Tried in a temporary browser build; not yet checked on a phone | v0.9.15 |
| Phone app A4 | Done: the website's seven themes in light and dark, start and ending tunes made from the same notes, vibration, a settings panel, invite links handled. Website links open the app only after the A5 build. Not yet checked on a phone | v0.9.16 |
| M9l Party Poster theme | Done: first of three new designs to try, added as an extra theme (default unchanged). B Night Club and C Desi Mehfil follow | v0.9.8 |
| M9k Typing notice | Done: while someone has the "Ask your own" box open, everyone else sees "<name> is typing a question…". A passing signal that is never stored | v0.9.7 |
| M9d Open rooms | Done: a host can list a remote room for strangers, approve or block who joins; adults only, no 18+, no photos. Also bolder Couples (Bold) top level, everyday Hinglish and centred deck rows | v0.9.0 |
| M10 Hardening | Not started | — |

## 0.1 Product summary (from BRD v1.0)
- **What:** a free, real-time multiplayer Truth or Dare web game that feels like a premium party game.
- **Principles:** guest-first (nickname only, no registration), free to run, easy sharing, privacy-first, lightweight, mobile-first.
- **Flow:** open the site → enter a nickname → create or join a room → configure the game → play (spin → select → Truth/Dare → next player).
- **Categories:** Friends Normal, Friends Bold, Couples Love, Couples Bold (18+), Opposite-Gender Friends, Group of Friends (Normal and Bold).
- **Selection tools:** bottle, pen and random wheel, in random or turn-wise mode, with re-spin, skip and pass.
- **Excluded from the MVP:** mandatory registration, social login, user-generated questions, AI, public room discovery, voice/video, paid features, permanent chat history, leaderboards.
- **Phases:** MVP; Phase 2 (text chat, reactions, notifications); Phase 3 (voice/video evaluation, more animations, optional profiles, statistics).

## 0.2 Conventions
- **Labels:** **[C]** = confirmed in official docs (§9.1). **[E]** = estimate. **[V]** = must be verified at M0.
- **Rules of the project:** every requirement of the BRD is kept unless it appears in the change log below; no paid service is ever mandatory; the server is the authority for every multiplayer outcome.
- **No magic strings (ADR-016, owner rule 2026-12-17):** every identifier, discriminator, status, error or command code, route, header name, environment key and config value is declared once in an `as const` object and used as `CONSTANT.KEY` (for example `ERROR_CODE.NOT_HOST`, `COMMAND_TYPE.TURN_SPIN`, `ROOM_STATUS.LOBBY`). Wire values never change. Human-readable UI copy and error messages may stay inline. Constants live in `shared/game/enums.ts`, `shared/protocol/{errors,command-types,routes}.ts`, `worker/engine/enums.ts`, `worker/http.ts` and the feature modules. ESLint (`no-restricted-syntax`) fails the build on string literals in `===`/`!==` comparisons and `case` labels; tests follow the same convention.

## 0.3 Milestone log

### M0 Foundation (in progress)
**Built and verified (2026-12-16):**
- Static-export Next.js 16 app (home page, `/status` page with on-demand health and WebSocket checks), Tailwind 4, strict TypeScript.
- Env validation (`src/config/env.ts`): localhost defaults outside production builds; in a production build both public variables (`NEXT_PUBLIC_REALTIME_URL`, `NEXT_PUBLIC_SITE_URL`) are required, so a forgotten Vercel variable fails the build. Tested.
- Cloudflare Worker (`worker/`): `GET /v1/health`, an Origin allow-list (exact or `*` host patterns) for HTTP and WebSocket, CORS, JSON 404s, and a **dev-only** `EchoDO` spike (hibernatable WebSocket, echo, and `setWebSocketAutoResponse` ping/pong). `RoomDO` replaces the spike in M2.
- 25 automated tests (unit + inside the Workers runtime via `@cloudflare/vitest-plugin`), all passing. A pre-commit hook runs `pnpm verify` (typecheck, lint, tests); CI runs it plus `pnpm build` on every push.

**Single-environment change (2026-12-16, ADR-015):** the owner asked for one environment everywhere. The `local` and `staging` Worker environments, the `ENVIRONMENT` and `NEXT_PUBLIC_APP_ENV` variables and the staging deploy path were removed. The health response no longer reports an environment. The dev-only WebSocket check on `/status` now shows "Not available in production (dev-only check)" instead of a red failure.
- A production build with no environment variables **fails** as designed; with them it emits a fully static `out/`.

**Toolchain decisions made during M0 (differences from the plan):**
| Plan said | What we did | Why |
|---|---|---|
| TypeScript latest | **TypeScript 6** | `typescript-eslint` (needed by `eslint-config-next`) does not support TypeScript 7 yet |
| `@cloudflare/vitest-pool-workers` | **`@cloudflare/vitest-plugin`** with **Vitest 4** | The pool package is deprecated and renamed; the plugin supports Vitest 4.1+ |
| `@cloudflare/workers-types` | `wrangler types` (generated, git-ignored, rebuilt by `pnpm typecheck`) | Always matches `wrangler.jsonc`; no extra dependency |
| Vitest config `.ts` | `vitest.config.mts` | The package is not `type: module`, and the plugin is ESM-only |
| (not specified) | Started with `local`/`staging`/production Worker environments, then **collapsed to production only** (ADR-015) | Owner decision: one environment everywhere. Local overrides live in gitignored `worker/.dev.vars`; tests override vars in `vitest.config.mts` |
| Commit identity | GitHub no-reply address for this repo | The repo is public; the owner's real email stays out of history |

**[V] items resolved at M0:**
| Item | Result |
|---|---|
| GitHub Actions on public repos | **Free** for standard runners **[C]**. The docs do not say "unlimited", and the private-repo free minutes are not stated as 2,000 on the pages we read, so we do not rely on that number. |
| Static asset requests vs the 100k/day Worker limit | Docs: static assets are "free and unlimited" and "only requests that hit a Worker will count" **[C]**. (Caveat: `run_worker_first` routes do invoke the Worker.) This supports the Cloudflare static fallback. |
| Rate Limiting binding on the Free plan | **Still not stated** in the docs. Decide at M2 by trying it on a real deployment. The in-room limits (token bucket, join caps) do not depend on it. |

**Still open (need a dashboard reading or later milestones):**
- Are `setWebSocketAutoResponse` heartbeat replies billed as DO requests? **Measured: no.** 2,000 pings produced about 8 Durable Object requests in 24 hours (see "Heartbeat billing probe" below).
- Does a Vercel Hobby pause affect the whole team? Not stated; keep treating it as team-wide.
- Output-gate wording (M2), Lucide icon names (M4).

**Deployed (2026-12-16):**
| Target | URL | Notes |
|---|---|---|
| Web (Vercel, production) | https://truth-or-dare-nu-seven.vercel.app | The name `truth-or-dare` was already taken on Vercel, so this is the assigned domain. Public (the per-deployment URLs sit behind Vercel login by default). |
| Realtime (Cloudflare, production) | https://tod-realtime.truth-or-dare.workers.dev | Dev routes **disabled**; only `GET /v1/health` is live |
| Realtime (Cloudflare, temporary staging) | https://tod-realtime-staging.truth-or-dare.workers.dev | **Deleted on 2026-12-17** after the heartbeat measurement below |

- Vercel project `truth-or-dare` (framework Next.js, production branch `main`) with `NEXT_PUBLIC_REALTIME_URL` and `NEXT_PUBLIC_SITE_URL` set for Production. An "ignored build step" (`[ "$VERCEL_GIT_COMMIT_REF" != "main" ]`) skips every build that is not from `main`, so no preview deployments exist. (`$VERCEL_ENV` is **not** available when that command runs: the first attempt cancelled the production build too and had to be redeployed.)
- GitHub secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` are set; CI deploys the Worker **only from `main`**. Branches run CI (verify and build) but never deploy.
- The `/status` page on the production site shows the dev WebSocket check as "not available in production" (dev routes are off). To exercise the WebSocket path, run the Worker locally (`pnpm dev:worker` with `worker/.dev.vars`).

**Live checks run after deployment (all passed):** the production site embeds the production Worker URL and no localhost URL; production `/v1/health` returns 200 for the site's origin and for no origin, and 403 for an unknown origin; the production dev route returns 404; the (now temporary) staging WebSocket echoed and answered heartbeat pings over the real internet.

**Heartbeat billing probe (done, 2026-12-17):**
- Ran `node scripts/heartbeat-probe.mjs` against the staging Worker: 1 WebSocket + 2,000 pings, 2,000 pongs received, between **17:43:14 and 17:44:24 UTC** on 2026-12-16.
- In the Cloudflare dashboard, open the staging Durable Object's Requests metric for that window. Increase of about **1** means heartbeat replies are free; about **100** means they are billed at 20:1; about **2,000** means 1:1. Record the result in §5.5, then delete the staging Worker. If the reading is not taken, re-measure at M2 on the real room object (the probe now targets a local Worker by default, and the production Worker has no dev route).
- **Result (owner's dashboard reading):** the staging Durable Object showed **8 requests in the last 24 hours** (3 in the Requests chart), with 0 errors and 0 storage operations. That is far below the ~100 (billed 20:1) or ~2,000 (billed 1:1) that billing would have produced, so **auto-response heartbeat replies are not billed as requests [C, measured]**. The few requests counted are the upgrade and the real (non-heartbeat) messages. The staging Worker has been deleted.

### M1 Pure engine (done, 2026-12-17)
**What exists (all pure TypeScript, no I/O; runs in Node and, in M2, inside the Durable Object):**
- `shared/game/`: enums (`as const` objects, ADR-016), constants, the seven decks, settings schema with phase rules, nickname rules, spin geometry, seeded and crypto RNG, prompt selection (deck, difficulty, audience, setting, minimum players, no-repeat with reshuffle).
- `shared/protocol/`: error codes with details, close codes, and the Zod command schemas (strict objects, 4 KB frame cap, byte-accurate size check).
- `worker/engine/`: the reducer `reduce(state, input, ctx) -> result`. It works on a clone, so a rejection leaves the state untouched. `changed` is computed by comparison and the version bumps only when something changed. Parts: membership (join, seats, kick, leave, host transfer), turns (spin, re-spin, choose, skip, pass, done, absent, target leaves), lifecycle (presence, host grace and promotion, absence, deadlines, expiry), game flow (settings, start, pause, resume, end, play again), selection (random with avoid-repeat, turn-wise), and `buildSnapshot`.
- `buildSnapshot(state, now)`: an allow-list of what clients may see. No device hashes, no idempotency ring, no no-repeat list, only the current prompt, the effective turn phase (a finished spin already reads as "choosing"), skips and re-spins left, and pass counts hidden when the host chose so.
- `deadlines(state)` and `nextDeadline(state)`: the single list the Durable Object will arm its one alarm from.

**Verification:** 255 tests in total. 241 run in plain Node (`pnpm test:coverage`, gated in CI at 90% lines, statements and functions and 85% branches; actual 99.5% / 98.5% / 99.3% / 95.7%). The randomised simulation plays 50 seeded games of 300 random inputs each (legal and illegal commands, joins, disconnects, clock jumps), deep-freezes the state before every input, and checks about 20 invariants after each accepted one. It found one real gap on its first run: a shared-screen seat could be the actor of a command (creating a seat controlled by a seat). The reducer now rejects commands from non-device actors.

**Convention added during M1:** no magic strings (ADR-016, §0.2).

**Decisions made while building M1 (worth knowing):**
- Changing the deck also resets the difficulty levels to the new deck defaults, so `settings.changed` lists both.
- A no-op command (for example an empty settings patch) still counts as a change, because the command id enters the idempotency ring; clients get an ack and the version moves.
- In Local mode the game pauses the moment the host disconnects; in Remote and Mixed modes the host keeps the role for 30 s first.
- Absence (60 s offline during a turn) only runs while the game is playing, and every pause restarts the offline clocks so a pause is never held against a player.

### M2 Room Durable Object + persistence (built 2026-12-17)
**What exists:**
- `RoomDO` (`worker/room/`): one SQLite-backed Durable Object per room, a thin I/O shell around the pure engine. Rule for every handler: do async work (hashing) first, then one synchronous section: read state, `reduce`, write to SQLite in one transaction, swap the state, broadcast. Nothing can interleave inside it.
- **Write-through:** an accepted change is saved (room row plus only the players whose data changed) before it becomes the live state. A failed write rejects the command with `SERVICE_DEGRADED` and leaves memory, storage and clients as they were.
- **Recovery:** the constructor reloads the room from SQLite, then reconciles each device player's online flag with the sockets that actually survived (hibernated sockets stay connected). Handled command ids are in the persisted idempotency ring, so a retry after eviction is still applied once.
- **Alarm:** one alarm for the engine's deadlines plus the 10 s hello timeout. It is only ever moved earlier (each `setAlarm` is a row write); a too-early alarm ticks harmlessly and re-arms. Expiry broadcasts `room.closed`, closes sockets with 4002, then `deleteAlarm` and `deleteAll`; the code can be reused with a new epoch.
- **Identity:** guest token (128 bits) shown once; only salted SHA-256 hashes of the token and of the device id are stored, salted with the room epoch. Resume checks the hash in constant time; kicked or departed players lose their token; one socket per player (a newer one replaces the older with 4004).
- **HTTP:** `POST /v1/rooms` (validated body, 4 KB cap, room-code allocation with up to 5 collision retries, per-IP brake of 10/min kept in Worker memory, `CREATE_ROOMS_ENABLED` kill switch), `GET /v1/rooms/:code` (no nicknames), `GET /v1/rooms/:code/ws`. All three need a browser Origin on the allow-list.
- **Abuse limits (L2):** 10 messages/s with burst 20 per socket (then `RATE_LIMITED`, closed with 4008 after 5 strikes in a row), 20 joins/min per room, sockets at most max players + 4.
- Placeholder prompts (`worker/prompts/placeholder.ts`) make the game playable now; M3 replaces them.

**Verification:** 333 tests (78 more than M1), 58 of them inside the real Workers runtime: create and join over HTTP/WebSocket, auth failures, device binding, eviction with sockets hibernated and closed, idempotency across eviction, write failure with rollback, expiry and host promotion with a controlled clock, rate limits, persistence round trip and minimal row writes.

**Found while building:** (1) Durable Object SQLite rejects `PRAGMA user_version` (`SQLITE_AUTH`), so the schema version is a row in a `meta` table. (2) A reconnect counts as activity, so it bumps the room version even if nothing visible changed. (3) The RPC type of `init()` loses the error type, so the Worker narrows with `"error" in result`.

**Decisions / open [V]:** the Workers Rate Limiting binding is not used: the per-IP creation brake is best effort in one isolate and the strict limits are inside each room. Whether the binding is available on Free is still [V]. Output-gate wording is still [V]; the code relies on SQLite writes being durable before any message leaves.

### M3a Content system (built 2026-12-17)
**What exists:**
- **Authoring format:** `content/decks/<deck>.json`, one file per deck, with `{id, type, difficulty, setting, audience, minPlayers, text, tags, rev}` per prompt (the deck comes from the file). `content/GUIDELINES.md` holds the editorial rules; `content/blocklist.json` holds the word lists.
- **`shared/content/`** (pure code, in the 90% coverage gate): `schema.ts` (Zod: text 12–180 characters ending in punctuation, no stray or invisible whitespace, ids, tags, revisions), `lint.ts`, `similarity.ts`, `balance.ts`, `library.ts` (loads and validates the JSON, converts to the engine's `Prompt`).
- **Lint gates (errors):** unique ids, id starts with its deck, difficulty belongs to the deck, audience placement (18+ decks all `adult`; decks without an 18+ pool all `all`), banned terms anywhere (self-harm, minors, violence, illegal or dangerous acts, private data, unfinished markers), **adult wording only in `adult` prompts**, physical-contact wording only in `in-person` prompts, dares are not questions, and **near-duplicates** (character-trigram Jaccard ≥ 0.75 between two prompts of the same type, across all decks).
- **Launch gates (`pnpm content:launch`, switched on in CI at M3b):** volume per deck against the §8 table, truth/dare split no more lopsided than 60/40, at least 4 prompts per difficulty and type, and **no coverage holes**: for every deck a room may use, each single difficulty, each type and each room mode (mixed rooms only get `any`-setting prompts) the real selector must find a prompt for the smallest group.
- **Commands:** `pnpm content:check` runs inside `pnpm verify` (so the pre-commit hook and CI fail on bad, duplicate or misplaced content) and prints a per-deck balance table.
- **Seed content:** 34 real prompts (4 per deck, plus 2 in each 18+ pool) so the whole path runs on real files. The Worker still serves the placeholder prompts until M3b makes the library complete; wiring it earlier would let a room hit an empty pool.

**Verification:** 384 tests (51 more than M2); `shared/content` is at 100% statements and lines and 97.9% branches. Tests cover every lint rule from both sides (what is flagged, what must not be), the launch gates against a synthetic library that exactly meets the targets, and the real files.

**Found while building:** an end-to-end check (putting "hangover" in an all-ages prompt) passed, because the adult list had "hungover" but not "hangover". The word is now listed, and tests run the real blocklist against known-bad and known-innocent text so a gap like this shows up as a failing test.

**Decisions:** (1) Terms match whole words after punctuation and apostrophes are removed, with an explicit `*` for prefixes, because plain substring matching flags innocent words ("bra" in "brave", "strip" in "stripe"). (2) The lint takes the blocklist as a parameter, so tests use tiny lists and the real list can change without touching code. (3) The build runs on `tsx` (a dev dependency) because the shared code uses extensionless imports that Node's built-in TypeScript support does not resolve.

### M3b Launch content (built 2026-12-17)
**What exists:**
- **480 prompts** in `content/decks/`, exactly the §8 table: 60 per deck (30 truths, 30 dares), plus an 18+ pool of 20 (10 and 10) in Friends Bold, Opposite-Gender Friends and Group Bold, and 60 adult prompts in Couples Bold. Every difficulty level of every deck has 4 or more truths and 4 or more dares (most have 10 or 15).
- **Launch gates are now part of `pnpm verify` and CI** (`pnpm content:launch`): volume, truth/dare balance, no thin cells, and no coverage holes for any deck, difficulty, type or room mode.
- **The Worker serves the real library** (`worker/prompts/catalog.ts`). The placeholder generator stays only as the engine tests' fixture.
- **Leak check:** `pnpm content:check-web` runs after the web build in CI and fails if any prompt text appears in `out/`. The library, and the 18+ prompts above all, exist only in the Worker bundle. Checked now: 480 prompts against 26 built files, none found.
- **Settings mix:** 445 prompts are `any` (work in person and on a call), 35 are `in-person` (touching, holding hands, drawing the person next to you), none are remote-only. Remote and mixed rooms therefore draw from the `any` prompts, which is every deck's full range of difficulties.

**Verification:** 388 tests. Writing the library caught three cross-deck near-duplicates in the first pass (for example "the one thing you would change about…" in two decks) and the blocklist already caught adult wording; all fixed before the gate went on.

**Not yet done (needs the owner):** a human read of the wording. The checks guarantee structure, placement and similarity; they cannot judge taste or tone. The extreme truths and the 18+ pools deserve the closest read; any prompt can be reworded without changing its id behaviour (bump `rev`).

### M4 Design system (built 2026-12-17)
**What exists:**
- **Six themes in light and dark** (12 palettes) in `src/theme/themes.ts`, one typed table of colours, radii, shadow, fonts and icon stroke. `pnpm theme:generate` turns it into `themes.generated.css` and a pre-paint script `public/theme-init.js`; a test fails if either drifts from the table. Any element can preview another theme by setting only `data-theme` (used by the theme picker and the "every theme at a glance" strip).
- **Automatic contrast gate:** every theme in both modes must reach WCAG AA: body and muted text 4.5:1 on the page and on cards, labels on filled primary/truth/dare buttons 4.5:1 (the label colour is chosen automatically), accent colours 3:1 as icons and outlines. 77 theme tests, 12 combinations.
- **Fonts:** eleven OFL families self-hosted through Fontsource. All faces are declared, but a browser downloads only the family the active theme uses.
- **Personal preferences** (`src/prefs/`): theme, appearance (light/dark/auto), motion (full/reduced/off, starting reduced if the device asks), sound and volume, vibration, text size, "remember my last setup", last nickname. Saved in `localStorage`, mirrored to other tabs over a `BroadcastChannel`, and tolerant of blocked storage, a missing channel and corrupt data. The theme is applied before first paint, so there is no flash.
- **Components:** Button (44 px minimum), Card, Truth/Dare chips (always icon + word + colour), 18+ badge, segmented control, switch, slider, the preferences panel, deck covers for all seven decks.
- **Icons:** one `ICON` map (Lucide plus two custom, `BottleIcon` and `WheelIcon`) so a screen never imports Lucide directly. All plan names resolved, which closes that [V] item (Lucide renamed one: `MessageCircleQuestion` is now `MessageCircleQuestionMark`).
- **Illustrations:** a shared `Illustration` frame that colours shapes from theme variables, plus the landing hero, "waiting for friends" and "room not found". The other illustrations come with the screens that need them (M5 to M9).
- **Bubble theme:** glossy surfaces, a pop on press, and ten drifting bubbles animated with transforms only; the bubbles stop in Reduced and Off motion.
- **Pages:** the landing page now uses the hero and the theme; `/design` shows preferences, every theme, buttons, decks, illustrations and icons.

**Verification:** 492 tests (about 100 more than M3b). `pnpm theme:screenshots <dir>` builds a screenshot of `/design` for every theme, mode (light/dark) and width (390 and 1280 px) in a real Chrome, and reports console errors and horizontal overflow: 24 screenshots, none found. I reviewed them by eye for all themes. A real-Chrome check with two tabs confirmed that a theme and appearance change in one tab shows in the other within half a second and survives opening a fresh tab. Landing first-load JavaScript is 181.3 KB gzipped against 180.0 KB before M4.

**Deviations and findings:**
1. One plan colour changed: Bubble light truth is #0b7a6e (plan #0f9f8f), because the plan colour is below 3:1 on the Bubble light page (#eaf6ff). The other eleven palettes use the plan colours exactly; surfaces, borders and text colours were not specified in the plan and were chosen here.
2. **The plan's JavaScript budget (90 KB landing) cannot be met by this stack.** The unchanged M0 skeleton is already 180 KB gzipped, almost all of it the Next.js and React runtime. The budget needs re-baselining at M10 (a realistic target is the 180 KB baseline plus 20 KB per screen). Zod was kept out of the preferences code for this reason: it cost about 30 KB on every page.
3. A CSS layering trap found in review: a hand-written `.card` rule outside Tailwind's layers silently beat `bg-truth` on the deck covers. Component classes now live in `@layer components`.
4. The pre-paint script is a synchronous external file on purpose (it must run before first paint) and is served from the site itself, so the strict Content-Security-Policy at M10 needs no inline-script exception.

### M5 Entry flows (built 2026-12-17 to 2026-12-18)
**What exists:**
- **Pages (all static):** landing (hero, quick-join box, "resume your room" banner, how it works, the seven decks, promises, JSON-LD), `/create`, `/join`, `/room` (stub), `/rules`, `/privacy`, plus `robots`, `sitemap`, a web manifest and a generated 1200 x 630 share image (`pnpm og:generate`). `/join` and `/room` are `noindex`.
- **Create wizard (five steps):** mode (Local or Remote; Mixed is not offered until its UI exists) → audience (all ages, or an 18+ room with host attestation) → nickname → deck → settings. It is pre-filled from the saved setup when "remember my last setup" is on. The adult-only deck is shown but locked in all-ages rooms, and turning 18+ off drops it. Every step validates before moving on; the final step sends the strict `POST /v1/rooms` request.
- **Join flow:** accepts a code or a pasted invite link, asks the Worker about the room (status, mode, 18+, seat count), requires a confirmation for an 18+ room, and stores a join intent. The real seat-taking over WebSocket arrives in M6.
- **Same-browser seat reuse:** the room seat (`playerId`, token, epoch) is kept per room code in `localStorage` (with an in-memory fallback). A browser that already holds a seat is offered "Go to the room" instead of a second seat.
- **Room page (stub):** confirms the room, shows the invite link with copy and share buttons, and says the lobby is next.
- **Zod-free client:** the browser never imports Zod. Defaults and choices live in `shared/game/settings-options.ts`, the device-id rule in `shared/protocol/ids.ts`, and the API and storage validators are hand-written. Drift tests compare them with the real Zod schemas, so they cannot diverge silently.
- **Hydration-safe stored values:** `useIsClient()` plus a `key` remount lets the first render match the server HTML and then switch to the stored values, without a hydration mismatch or a setState-in-effect.
- **Themes got their own character** after owner feedback ("theme does not look good enough apart from bubble"). Neon, Minimal, Retro, Playful and Classic now differ in atmosphere and shape, not only hue: layered backdrops (orbs, perspective grid floor, pixel stars, confetti shapes), gradient-lit or hairline or pixel-notched or outlined or double-rule cards, and a distinct title style. Rules live in `src/theme/effects.css` and `ThemeBackdrop`, never set `background-color` (so tokens and the contrast gate stay true), and motion stops in Reduced and Off.
- **Scripts:** `pnpm e2e:entry` (real Chrome against a local Worker and the static site), `pnpm audit:a11y` (axe over 6 themes x 2 modes x 11 screens), `pnpm serve:build` (compressing static server for Lighthouse), `pnpm og:generate`. The static server is shared in `scripts/lib/static-site.ts`.

**Verification:** 563 unit tests in 41 files (up from 492). **End-to-end, 27 of 27 checks** in real Chrome: landing, rules and privacy; creating an all-ages and an 18+ room; the seat key stored; the room page; remembered nickname and deck; deck lock and unlock; attestation blocking; joining by invite link; 18+ join blocked without confirmation; short and unknown codes; a host browser offered "Go to the room"; the server refusing an 18+ room without attestation (400 `AGE_ATTESTATION_REQUIRED`) and the adult-only deck in an all-ages room; no console or network errors. **Accessibility:** axe over 132 page states reports nothing at any severity after fixes. The audit found real problems (the 18+ badge over a deck cover, error text below 4.5:1 in light themes, a heading-order skip); all are fixed. **Lighthouse (mobile, simulated, compressed local build):** Accessibility, Best Practices and SEO are 100 on all four pages. Prompt-leak check: 480 prompts against 68 built files, none found.

**Deviations and findings:**
1. **Lighthouse performance was below the plan's 90 (fixed in M9a, see its log):** landing 86, create 86, rules about 91 (the gate says at least 90). The real LCP was 1.5 s; Lighthouse's simulated 4x CPU throttle gives about 3.3 s, and the cost is framework JavaScript on the main thread (total blocking time about 280 ms). What was done: font preload, a lazy-loaded preferences panel, immutable caching and compression in the local server. The rest needs the JavaScript budget re-baselined at M10 (see M4 finding 2). Accepted for now.
2. **The plan's "age gate" is host and guest attestation** (a self-declaration), not a separate gate page, and the wording says plainly that it is not age verification (ADR-014).
3. **The room page is a stub.** Joining stores an intent; the lobby, seats and WebSocket arrive in M6.
4. **Static-export prefetch quirk [C, measured]:** Next requests `/x/__next.x.__PAGE__.txt`, but the export writes `x/__next.x/__PAGE__.txt`. Vercel serves the dotted path (200); local servers need a mapping (applied before path normalising, because Windows flips slashes).
5. Still open [V]: Workers Rate Limiting binding on Free (not used), the output-gate wording, and whether a Vercel Hobby pause covers the whole team. Owner review of the 480-prompt wording is still pending.

### M6 Lobby, seats, tab guard, mobile audit (built 2026-12-18)
**What exists:**
- **Realtime client (`src/realtime/`):** `RoomClient` owns one WebSocket: hello (join or resume), heartbeat every 30 s with a 10 s pong timeout, reconnect backoff 0.5/1/2/4/8 then 10 s with 25% jitter (never gives up once welcomed; reports unreachable after 8 failed first attempts), re-sending unacknowledged commands with the same `cmdId` (30 s lifetime), snapshot version ordering, a small notice queue and a clock offset from the lowest round-trip sample. Close codes map to end reasons (left, removed, room closed, replaced, refused, outdated). It takes its browser parts as injected dependencies, so 38 tests run against a fake socket and clock.
- **Tab guard (`tabGuard.ts`, ADR-019):** one tab per browser per room through a Web Lock named `tod:room:<code>`. A second tab waits in the lock queue and shows "This room is open in another tab" with **Use here**, which steals the lock; the old tab goes back to waiting. Closing the active tab promotes the waiting one. Without Web Locks a BroadcastChannel election is used (probe, active, takeover, released). Without either, the tab is simply active.
- **Room page:** looks the room up first, then resumes a stored seat, joins from a stored invite intent, or shows the join form inline (with the 18+ confirmation). Removed, room-closed, replaced and refused states have their own screens.
- **Lobby:** code card with copy, player list with host and "You" badges and Away status, host controls behind **Manage** (make host, remove from room, remove seat; a second tap confirms), seat manager for local and mixed rooms (add and remove seats, names up to 20 characters), invite box (link, copy, share), connection banner, notice toasts, sticky action bar (Start game for the host, waiting line for guests, Leave with a second tap).
- **Settings sheet:** a dialog (bottom sheet on phones) with **Game** (editable by the host while the phase allows, read-only for others) and **My preferences** tabs.
- **In-game shell:** pause, resume, end and play again work end to end; the spinner and turns are placeholders until M7 and M8.
- **Shared Zod-free frames:** frame names live in `shared/protocol/frames.ts`, and `canChangeSetting` with its phase table in `shared/game/settings-options.ts`, so the browser still imports no Zod.
- **Mobile audit (owner request: "mobile friendly in all scenes"):** `pnpm audit:mobile` visits about 31 real screens (public pages, five create steps, join states, header preferences, join form in a room, lobby as host and guest, manage panel, settings, tab takeover, local lobby with long names, removed, in-game) at 320x568, 360x740, 412x915, 844x390 landscape, 768x1024 and 1280x800, and all six themes at phone sizes for the stress screens. It checks horizontal overflow, tap targets of at least 44 px (a label counts for switches and radios), form fields of at least 16 px, text of at least 12 px, and the viewport meta (pinch zoom allowed, `viewport-fit=cover`). Screenshots are saved for review.
- **Scripts:** `pnpm e2e:lobby`, `pnpm audit:mobile`, `pnpm audit:a11y:rooms`; shared helpers in `scripts/lib/e2e-kit.ts` and the scene library `scripts/lib/scenes.ts`.

**Verification:** 645 unit tests in 46 files (up from 563). **`e2e:entry` 27 of 27** and **`e2e:lobby` 43 of 43** in real Chrome against a local Worker: three browser profiles in sync, toasts, host-only settings, two-tap removal, host transfer, a dropped socket (simulated with `routeWebSocket`) reconnecting and showing Away, the second tab held back then swapped with Use here, the second tab promoted when the active one closes, a second join from the same browser refused with the "already in this room" copy, start, pause, end and play again, local-room seats surviving a refresh, no console or page errors. **Accessibility:** axe over the room screens, 144 checks (12 screens x 6 themes x 2 modes), reports nothing serious or critical. **Mobile:** 294 visits, no problems after fixes.

**Deviations and findings:**
1. **Mobile findings fixed:** the header overflowed at 320 px (now wraps); switch labels were 25 px tall; one-character segmented options were 39 to 43 px wide; the footer "Privacy" link was 43 px wide; the design page Back link was 20 px tall; there was no `viewport-fit=cover` and no safe-area padding; the sticky "Start game" label wrapped to two lines at 320 px (Leave now reads "Leave" on phones and "Leave room" from the small breakpoint up, with the full name kept for screen readers).
2. **axe found a real problem:** a read-only settings panel was a scrollable region with nothing focusable in it, so keyboard users could not scroll it. It is now a focusable labelled region.
3. **Harness artefact, not an app bug:** switching the theme attributes on a page in a background tab left CSS transitions half done (Chrome does not advance them), which produced false contrast failures. The room audit now turns transitions off before measuring.
4. **Clean build requirement:** `next build` can fail on `/_global-error` ("Cannot read properties of null (reading 'useContext')") when a stale `.next` folder exists. `rm -rf .next` fixes it; CI always starts clean.
5. **Intermittent test failures under load** (one simulation test and two `worker/room/socket.test.ts` tests failed once each during full-suite runs at M5, passing alone and on re-run). Not reproduced at M6; to be investigated at M10.
6. **Game screens are placeholders:** the spinner arrives at M7 and the turn loop at M8.
7. Still open [V]: Workers Rate Limiting binding on Free (not used), the output-gate wording, and whether a Vercel Hobby pause covers the whole team. Owner review of the 480-prompt wording is still pending.

### M7 Spinners (built 2026-12-18)
**What exists:**
- **One pointer angle for every tool (`src/features/spinner/`):** the server already plans each spin (`startAt`, `revealAt`, `finalAngle`, seat order). `spinMath.ts` turns that plan and the server clock into the pointer angle at any moment: rest angle before the start, an ease-out curve (1 - (1 - t)^4) to the server's exact final angle, then that angle from the reveal on. It is a pure function of the time, so a device that reloads, joins or wakes mid-spin lands on the same frame as everyone else, with no per-device state.
- **Server clock:** the realtime client's min-round-trip clock offset (M6) is passed to the stage; `useSpin` drives frames with `requestAnimationFrame` (Full and Reduced) or two timeouts (Off).
- **Motion levels:** Full runs the whole spin; Reduced turns the pointer quickly (450 ms) to the final angle and then waits for the reveal; Off jumps to the final angle at the start. The reveal time is the server's in all three, so everybody learns the result at the same moment.
- **Three tools, one geometry:** Bottle and Pen turn in the middle of a ring of player chips (seat 0 at the top, clockwise); the Wheel has one slice per player centred on the seat angle, turns the opposite way, and has a fixed pointer on top. Seats come from the server's plan, chips shrink from 44 to 30 px so 16 players fit a 320 px phone, and the picked player's chip is highlighted after the reveal.
- **Six theme skins:** colours, outline weight, glow and shine are CSS variables per theme (Neon glow, Minimal line, Retro hard outline with crisp edges, Playful thick outline, Classic warm metal, Bubble glossy). Skins never change geometry, so the same angle appears in every theme.
- **Controls:** the host (or the current player when "who can spin" allows it, including a device that controls a shared-screen seat) sees **Spin**; others see who they are waiting for. After the reveal the host can **Re-spin** while re-spins remain. Choosing truth or dare and prompts are the turn loop (M8).
- **Accessibility:** the drawing is decorative (`aria-hidden`) with a labelled stage and a live caption ("Spinning…", "Tom was picked."). Data attributes (`data-spin-state`, `data-spinner-angle`, `data-spin-target`) let tests read the result.
- **Scripts:** `pnpm e2e:spinner`; the shared scenes now include a 16-seat table and the three tools for `audit:mobile` and `audit:a11y:rooms`.

**Verification:** 13 new unit tests for the spin math (monotonic, exact final angle, every table size 2 to 16 lands on the planned seat in all three motion settings). **`e2e:spinner` 33 of 33** in real Chrome: three profiles with different themes and motion settings (Neon/Full, Retro/Reduced, Bubble/Off) show the same picked player and the same angle for bottle, pen and wheel; reveal times within 700 ms; a reload in the middle of a spin agrees afterwards; only the host sees Spin and Re-spin; a re-spin never picks the player just picked; play again returns to the lobby. **Mobile:** 348 visits at six sizes, including a full table of sixteen, no problems.

**Deviations and findings:**
1. **Audit false positives fixed, not ignored:** the wheel's letters are SVG text in the drawing's own units, which the text-size check misread; decorative drawn art is now skipped (the names are real text in the player list). A rotating wheel's box is wider at the corners than its picture and made the page scroll sideways by 12 to 15 px; the stage now clips it.
2. **Toasts overlapped the action bar** when it wrapped to two rows (found by the 16-seat screenshot); they now sit higher.
3. **Stepper presses are sent from the last value the server confirmed**, so fast repeated presses (a test pressing "More" eight times) do not add up; the scene waits between presses. Worth remembering for any scripted setting change.
4. **Target visible in the snapshot:** the snapshot already carries the target id and final angle from the moment of the spin, so a technically minded player could read the result a few seconds early. This is the same trade-off as ADR-006 (full snapshots); the interface shows nothing before the reveal. Noted for M10 review.
5. **Game screens still incomplete:** after the reveal there is no truth or dare choice yet (M8).

### M8 Turn loop (built 2026-12-18)
**What exists:**
- **The server already ran the whole loop** (choose, skip with a limit, pass, done, mark absent, automatic absence after 60 s offline, next turn, last result). M8 is the client for it: `src/features/turn/`.
- **`turnView.ts` (pure, 11 tests):** decides what one person is offered from the snapshot, mirroring the server's rules: the picked player (or the device that controls their seat) chooses, skips and passes; the host can also finish a turn; Skip disappears at the limit and Pass never does; the host can skip an offline player; nothing is offered while paused. The server still checks every command.
- **`TurnPanel`:** Spin (host or the current player, as the room allows), the choosing step ("Truth" / "Dare" only for the picked player and only the kinds the room allows, "X is choosing…" for everyone else), the prompt card (truth or dare chip with icon and word, large text, "For X"), Done, Skip (n left), Pass, Re-spin, an offline notice with "Skip X now" for the host, a paused state, and a one-line result of the last turn ("Zoya did the dare.", "Aman passed.", "Zoya was away, so their turn was skipped.").
- **State illustrations:** Choosing (speech bubble), Turn finished (burst with check) and Paused (sleeping bottle and a clock) in `src/illustrations/TurnStates.tsx`, theme-aware like the rest.
- **Friendly error text** for stale turns, skip and re-spin limits, no prompts and nobody to pick.
- **Settings during a turn:** unchanged from M6: locked while a turn is under way, open again between turns (now covered by a real-browser check).
- **Scripts:** `pnpm e2e:turn`; the connection-drop helper (`Link`) moved into the shared e2e kit; the audit scenes now include the choosing, prompt and paused states.

**Verification:** 11 new unit tests (669 in total). **`e2e:turn` 25 of 25** in real Chrome with three browsers: only the picked player gets Truth and Dare; everyone sees the same dare; the host can finish but not skip or pass for someone else; other players have no turn buttons; settings are locked mid-turn and open again after; two skips then Skip disappears and Pass stays; the turn result shows for everyone; passing before choosing; a dropped connection mid-prompt returns to the same prompt and can finish it; the host skips an offline player; the host leaves and the next player becomes host at once, can spin, pause and resume. **Mobile:** all scenes at six sizes (including a 16-seat table, the prompt card and the paused state) no problems. **Accessibility:** axe over the room screens, 204 checks across six themes and two modes, nothing serious or critical.

**Deviations and findings:**
1. **The timer is not in this milestone.** The only clock in a turn is the 60-second absence rule that already existed. The owner asked for time to be added; the proposed design (a per-prompt countdown, host setting) is in the roadmap notes and needs the owner's answers first.
2. **Prompt text is in the snapshot for the current turn only,** as designed; both languages will travel together once Hinglish arrives.
3. **Same finding as M7:** the target is in the snapshot from the moment of the spin; the interface shows it only after the reveal.
4. A scene check found that two elements can say "The game is paused" (a heading and the panel); tests now pick the first match.

### M8b Prompt timer (built 2026-12-19)
**What exists:**
- **Setting "Prompt timer"** (`turnTimerSec`: 0 = Off, 30, 60, 90, 120; default Off). Changeable in the lobby, when paused and between turns, like the other turn settings; locked mid-turn.
- **Server-owned clock:** the prompt gets an absolute end time (`promptEndsAt`) when it is drawn, and a new one when the player Skips. It is a deadline of the room's single alarm (`DEADLINE_TYPE.PROMPT_TIME`), and, like the spin reveal, any later input also notices it (`settleTurn`), so a late alarm never lets a command through that should have been refused.
- **A pause freezes it, however the pause happens:** the reducer compares the status before and after every input; playing to paused stores the time left (`promptLeftMs`), paused to playing sets a new end time. This covers the host's pause, no host, the shared-screen host going offline and too few players with one piece of code.
- **At zero nothing happens by itself (owner decision):** the turn is marked `timedOut`, everyone gets a notice ("Time is up for X. The host decides what happens next."), Skip disappears, the player can still finish or pass, and the **host may Pass or Done for them** (the engine now lets the host pass only after time is up).
- **Snapshot:** `promptEndsAt`, `promptLeftMs` and `timedOut` on the public turn. Rooms saved before the setting existed get defaults when loaded.
- **Client:** `timerMath.ts` (pure), `useCountdown.ts` (one re-render per second on the second boundary, counts down to the server end time using the realtime clock offset), a `PromptTimer` in `TurnPanel` (time, bar, warning colour for the last 10 s, a status line for screen readers at 30, 10 and 5 seconds only, no animation under reduced motion) and the "Time's up!" banner (the host is asked to choose Done or Pass, others are told the host decides).
- **Scripts:** `pnpm e2e:timer`; audit scenes `turn-timer` and `turn-timeup`.

**Content in the same stretch (PRs #12 and #13):** the owner found the 18+ questions "not actually 18+". All 120 adult prompts were rewritten twice: first flirtier, then frank and sexual ("bold means bold", the players have already confirmed they are adults). Ids, types and difficulties are unchanged, `rev` is bumped, physical and clothing dares are `in-person`, and `content/GUIDELINES.md` rule 6 now says what 18+ means: sex, fantasies, positions, turn-ons, hookups and steamy dares are fair game; pornographic or anatomical description, coercion, minors, named real people and anything dangerous are not; every prompt can still be passed. The owner still reviews the wording.

**Verification:** 13 engine tests (`worker/engine/timer.test.ts`), 6 `timerMath` tests, 4 `turnView` tests (692 in all with the Worker tests). **`e2e:timer` 15 of 15** in real Chrome with three browsers: every device shows the countdown within a second of the others, Skip gives a full clock, a pause of 6 seconds is not held against the player, at zero everyone is told and the host decides, Skip is gone, the host's Pass ends the turn and the next turn has no countdown. Regression on the same build: `e2e:turn` 25, `e2e:spinner` 33, `e2e:lobby` 43, `e2e:entry` 27; `audit:mobile` 408 visits clean (with the countdown and time-up scenes); `audit:a11y:rooms` 228 checks, nothing serious.

**Deviations and findings:**
1. The timer is one time for truths and dares (the optional separate dare time was not built).
2. The countdown re-renders once a second; a device with a very wrong clock offset could be off by that offset, which is the same limit as the spinner.
3. The timer is not shown while paused (the paused screen replaces the prompt); the time left is kept and is shown again on resume.

### M8c Player pictures and the Kasam oath (built 2026-12-19)
**What exists:**
- **Preset avatars (default):** every player gets one of 24 avatars (`shared/game/avatars.ts`, the order never changes) when they join, spread by seat so friends differ. A player changes their own with `player.setAvatar`; a device changes the shared-screen seats it controls. The picture shows in the player list, on the spinner ring and in the new strip.
- **Optional photos:** a host setting "Allow player photos" (`allowPhotos`, **off by default**, changeable at any time). When on, a player can add a photo from the "Picture" panel. The browser crops a centred square, scales it to **96 px** and re-encodes it as JPEG (a few KB, never above 24 KB) before sending, so the server never sees a full-size photo. The bytes go over HTTP (`PUT /v1/rooms/:code/photos/:playerId` with the guest token), not through snapshots; the snapshot carries only `avatar` and `photoRev` (a version, an upload time). Everyone loads `GET .../photos/:playerId?v=<rev>` with a one-year private cache, so each picture is fetched once per device.
- **Storage:** schema **v2** (`meta.schema_version`): `players.avatar`, `players.photo_rev` and a `photos` table (`player_id`, `rev`, `mime`, `data`). A photo row lives exactly as long as its player has one: removal, "photos off" and leaving all delete it in the same save (a signature check keeps the cleanup off the normal path). Rooms saved at v1 are upgraded on load.
- **Safety:** the server re-checks size (24 KB, enforced while streaming the body), image type (magic bytes: JPEG, PNG or WebP; SVG and anything else is refused), the guest token, that the uploader may change that player, that photos are on, and a 12 uploads per minute per room limit. The owner of a photo, the controller of a shared seat and the **host can remove it**. There is **no automatic image moderation** (none exists for free), so the setting's own text tells the host to allow photos only with people they trust; photos vanish with the room.
- **Strip above the spinner:** "Spins" on one side, "Picked" on the other (a "?" until the reveal), both with their pictures.
- **Kasam oath:** when a game starts, each device shows a dialog, "Kasam khao!": the player promises to tell the truth to every question and do dares honestly, with a Hinglish line and a small animated hand and glow (still under reduced motion). One tap closes it. It is a ceremony, not a server rule: it appears only at the very first turn, never for someone who reloads mid-game.
- **Support link:** "Buy me a coffee" in the footer (`SUPPORT_URL`), opened in a new tab with `noopener`.
- **Scripts:** `pnpm e2e:pictures`; the e2e kit now accepts the oath automatically whenever it blocks an action.

**Verification:** engine tests for avatars and photos (10), Worker tests over real HTTP (7: store, serve with caching, off by default, token and ownership, size and type, deletion on remove and on "off", survives eviction), shared and client tests for sniffing, cropping and the upload helper. **`e2e:pictures` 16 of 16** with two phones: default and chosen avatars, photos off by default, upload shown on both screens and really loaded at 96 x 96, host removal, "off" removes everywhere, and the strip. A security review of the upload route led to reading the body as a capped stream.

**Deviations and findings:**
1. A photo upload writes the photo row before the engine records the new version; if the save fails after a replacement the old picture's bytes are already gone (the version still points at it, so clients show the new bytes). Acceptable at this scale; a single transaction would fix it.
2. Photos are readable by anyone who holds the room code and the player id (an unguessable 72-bit id), because `<img>` tags send no Origin header. They are not listed anywhere and are deleted with the room.
3. The oath is not tracked by the server, so nobody waits for anybody; making the game wait for every swear would need a new turn state and an absent-player rule.

### M8d Game rules (built 2026-12-19)
**Owner requests:** "make sure if we give skip option its for complete game not for single turn" and "end game will automatically exit the person from all devices".

- **Skips are per player for the whole game.** The setting is `skipsPerGame` (was `skipsPerTurn`). The count is each player's `stats.skipped`, which resets only when a new game starts, so a skipped question never comes back as a fresh allowance on the next turn. At the limit the server answers `SKIP_LIMIT` ("You have used all your skips for this game."). With 1 skip and 5 rounds, a player can skip once in total. The Skip button still reads "Skip (N left)", where N is that player's remaining allowance.
- **End game closes the room.** When the host ends a game, `RoomDO.apply()` treats the `ENDED` state like expiry: it deletes the room and closes every socket with `CLOSE_CODES.GAME_ENDED` (4010). Clients show "The host ended the game" with a "Create a room" button and the coffee link, and forget the seat so a reload does not try to rejoin. The switch is one constant, `CLOSE_ROOM_WHEN_GAME_ENDS` in `worker/room/limits.ts`.
- **18+ options only behind a private link parameter.** `/create?after-dark=1` (constants `QUERY.ADULT_ACCESS`, `ADULT_ACCESS_VALUE`) is the only way to see the audience step, the 18+ switch, the adult-only deck, its covers' 18+ badges and the adult notes. Without it the wizard is mode, nickname, deck, rules; the landing page, deck list and the lobby deck list show no adult-only deck and no 18+ wording (rules and privacy pages still disclose how 18+ rooms work). Nothing on the site links to the parameter. **This is not a security boundary:** the server still enforces `isAdult`, attestation and the deck lock, and anyone who knows the parameter can use it. Joining an 18+ room by invite still shows the age confirmation.
- **A game screen that never scrolls and never changes height.** While a game is on, the site header and footer are hidden and `.game-shell` fills exactly one screen (`100dvh`, minus the iPhone home-bar inset; the page itself is `overflow: hidden`). Four zones: a top bar (title, **Players** sheet, **Game settings** sheet), the stage (who spins versus who is picked, then the spinner, drawn as the biggest square that fits using container-query units, with seat chips sized from the measured board), the **turn zone** (a fixed height, `clamp(13rem, 48dvh, 21rem)` (raised from 44dvh in M8e so a prompt with a timer fits a 320 x 568 phone), centred content, scrolling inside itself only as a last resort for a very long prompt) and an action row (Pause, End game, Leave; icons only under 400 px wide, with the words kept for screen readers). Screens wider than 5:4, such as a laptop or a phone on its side, put the stage and the turn zone side by side. Switching between spin, choose, prompt and paused swaps what is inside the zones and never their size. The player list moved into the Players sheet. Prompt text scales with the screen height (Retro's wide pixel font gets a smaller scale). The mobile audit now fails if a game screen scrolls up or down or if a zone is cut off (`AUDIT_SCENES` visits only matching scenes).
- **Consequence for M9:** the results screen and "play again" cannot live inside the room any more, because the room is gone the moment the game ends. M9 must either send the results with the closing message, or set the constant to false and let the host choose "Close room". The shareable result card also needs the final stats before the room closes. Decision needed from the owner before M9.
- **Tests:** engine tests for the whole-game allowance, a Worker socket test that every socket receives 4010 on end, a client test for the new close code; `e2e:lobby` 41/41, `e2e:spinner` 35/35 (a fresh room per spinner tool), `e2e:turn` 25/25, `e2e:timer` 15/15, `e2e:pictures` 16/16.

### M8e In-room chat and emoji reactions (built 2026-12-19)
**Owner requests:** "chatting option is really important in this try any free version of chatting" and "while chatting we have added some emoji or avatar whatever is light weight talking to friends with animation".

- **Design: chat lives only in the room's Durable Object memory.** It is never written to SQLite, so it costs no rows against the 100k/day write limit, matches the BRD ("no permanent chat history"), and disappears with the room. The last 50 messages are kept in a `ChatHub`; a socket that joins or reconnects gets them in the `chat.history` frame sent after `welcome`. Because memory is lost when the object is evicted, history can also vanish if everyone is idle for a while; the game state itself is unaffected.
- **Protocol:** client `chat.send {ref, text}` and `reaction.send {emoji}`; server `chat {message, ref?}` (the sender's copy carries its `ref`, which is how the sender's screen knows the message went through), `chat.history {messages}` and `reaction {id, from, emoji}`. A refused message gets `error CHAT_REFUSED` with a `reason` (empty, too long, invisible characters, link, blocked word); a muted room gets `NOT_ALLOWED`. Chat frames are never queued or re-sent after a reconnect, so an old message cannot appear later by surprise; the sender waits for the echo for up to 6 s and then sees "not sent".
- **Limits (per player):** 200 characters (counted in code points), burst of 4 messages then 1 per second; reactions burst of 6 then 3 per second. Chat frames also count against the existing per-socket abuse limiter.
- **Moderation:** the shared `cleanChatText` normalises text (Unicode NFC, collapsed spaces, no control or invisible characters except the joiner that emoji need) and rejects links. The Worker also checks the content blocklist categories self-harm, minors and privacy, with whole-word and prefix matching, the same engine the nickname check uses. Adult-only words are **not** blocked in chat: players in an 18+ room have already agreed to adult content. There is no report button and no human moderation; each player can **mute** another person for themselves (kept only while the page stays open; it is not saved). Under the IT Rules 2021 this is a friends-only, ephemeral, invite-code room, but the owner should take legal advice before a public launch.
- **Setting:** "Chat and reactions" (`chat`, on by default, host can change it any time, including mid-game). Chat is not offered in Local Group Mode, where everyone shares one screen. Rooms stored before this release read the default (on), because stored settings are merged over the defaults.
- **UI:** a **Chat** button and a **React** button, in the lobby action bar and in the game's top bar (icons only on phones under 400 px). The chat is a bottom sheet (dialog) with a message log (`role="log"`, announced politely), avatar bubbles, an unread badge that survives the move from lobby to game, a mute list and an input with Send. React opens a small popover of eight emoji (😂 ❤️ 🔥 😮 👏 😈 🙈 💀). A reaction floats up from the sender's seat for everyone; with Reduced motion it fades in place, with motion Off nothing animates and a screen reader hears "Riya reacted 🔥". Old reactions are never replayed after a reconnect.
- **Not built:** chat does not extend the room's idle expiry (a lobby that only chats is still closed after 30 minutes without game activity); no reactions history; no per-message deletion by the host.
- **Mobile audit:** the new chat and reaction scenes found two layout problems that were fixed: the Send button was pushed past the screen edge on a 360 px phone (the form grid needed `minmax(0, 1fr)`), and a long dare plus the timer overflowed the turn zone on a 320 x 568 phone (turn zone raised to 48dvh, and prompts over 110 characters use a smaller font).
- **Tests:** 6 chat-hub and filter tests in the Worker, 6 for the shared text clean-up, 5 for the unread-badge helpers, a socket test block (history on join, echo with ref, refusals, rate limit, Local mode, host switch), 9 client tests (echo, timeout, never queued, history replace, reactions), view tests for unread badges, shared `cleanChatText` tests; `e2e:chat` 19/19 (two browsers: send, receive, unread badge, mute, switch off, reactions); worker test timeout raised to 20 s after a CI flake. Mobile audit and axe (rooms and pages) rerun on the finished build.

### M8f Game length, passes and results (built 2026-12-19)
**Owner requests:** "I want limited turns that will decide before starting the game", "I dont want infinite game", "show this many questions will be asked, this many completed", "after this finished we will show the result so that all persons can share", pass limited like skip, re-spins default 0, "remove the text select option its game not website", "whatever is clickable show the finger pointer, whatever is not show something creative".

- **Game length (`totalTurns`).** Choices 5, 10, 15, 20, 30, 50 (default 15). It can change only in the lobby, so it is decided before the game starts. `resolveTurn` ends the game when `turnCounter` reaches the limit (any outcome counts as a turn, including a skipped absent player). The snapshot carries `progress: { played, total }`; the game screen's top bar shows "Turn 3 of 15".
- **Results.** A game that reaches its last turn becomes `ENDED` and the room **stays open**: everybody sees a ranked list (most "done" first, then fewest passes), the number of turns played, a **Share results** button for every player (Web Share where the browser has it, otherwise the text is copied) and, for the host, **Play again**. The room still closes by itself 15 minutes after the game ends (`EXPIRY_AFTER_ENDED_MS`). **ADR-025 is narrowed:** only the host pressing **End game** closes the room at once (close code 4010); `RoomDO.apply` tells the two cases apart by looking at the input. The graphic share card from the plan is still to come.
- **Passes are an allowance.** `passesPerGame` (0, 1, 2, 3 or 5, default 1), counted from `stats.passed`, error `PASS_LIMIT`; the button reads "Pass (N left)". The host passing for a player after the prompt timer ran out does not count against the allowance and is never refused. Reason: with unlimited passes everybody can refuse everything and the game stops being a game.
- **Re-spins default to 0** (the setting stays, host-only, 0 to 3).
- **No text selection.** `user-select: none` for the whole page, except inputs and the chat log. The room code and link have Copy buttons.
- **Cursors.** A pointing hand on everything clickable (links, buttons, switches, radios, summaries), a "not allowed" cursor on disabled controls, the text cursor in fields, and a small sparkle cursor everywhere else (an inline SVG, so there is no extra request). Touch screens ignore all of it.
- **Small fixes:** "Go to home" under the room-not-found messages on the join and room pages; the Worker abuse test sends three times the burst so a busy machine cannot let the bucket refill.
- **Tests:** engine tests for the pass allowance and the game length, a view test for the Pass button, `e2e:results` 16/16 (picks 5 turns, plays them with two browsers, checks the turn counter, the results on both screens, Share, that the room stays open after a reload and that Play again returns to the lobby). The testkit lifts both allowances to a million unless a test sets them, so long simulations are not cut short.
- **Not done yet (queued, in the owner's words, see the memory note):** English and Hinglish text for every prompt with a language toggle above the question (and a saved setting); answers other players can see (quick replies for some questions, free text for the rest); +50 prompts in every deck and more decks; more "embarrassing" prompts in the Bold decks inside the Indian-law ceiling; more spinners; a party sound of about 3 seconds and a graffiti-style visual; a UI/UX polish pass; easier chat and reactions; a performance check (Lighthouse 86 vs 90); a settings error that is easy to miss when a turn is in progress; **public rooms** with a "Join a random group" page beside "Join with a code" (needs a registry of open rooms, host approval and stronger moderation).

### M8g Two more decks (built 2026-12-19)
**Owner request:** "cant we increase 1 or 2 more deck? I want to show more options to users".

- **Icebreakers** (easy and medium, for people who have just met) and **Office mates** (work-safe, on or off a call), 60 prompts each (30 truths, 30 dares, all audiences, nothing 18+), so the library is now **9 decks and 600 prompts**. Each deck needed one `DECK_ID`, one entry in the deck catalogue, one import in the library, one launch target (60), a cover accent, a blurb and an icon (Handshake, Briefcase); the pickers and lobby lists read the catalogue, so nothing else changed.
- The content gates earned their keep: they rejected one prompt for containing "huge" (the contact rule matches the prefix "hug") and five prompts that were 76 to 100 percent similar to existing ones; all six were reworded.
- Prompts are English only for now; the Hinglish pass (a `hinglish` field on every prompt and a language toggle) will cover all nine decks.
- **Checks:** `pnpm content:launch` OK, 784 tests, `e2e:results` (plays a real game with Icebreakers) 16/16, `e2e:entry` 30/30, mobile audit (create, deck and landing scenes, 240 visits) and page accessibility audit (132 checks) clean.

### M8h Interface fixes, a matrimony deck and a data-protection review (built 2026-12-19)
**Owner requests:** a settings error that was only visible after scrolling up, easier chat and reactions, "add 1 more deck where a new person met because of shaadi.com, jeevansaathi, matrimony websites" (values, family, future plans), and "make sure to check for DPDP act as well".

- **Settings.** Every setting that cannot change during a turn is now disabled while a turn is under way (before, only some were, so the server refused the rest), and a refusal appears in a banner that sticks to the top of the sheet whatever the scroll position.
- **Chat and reactions, easier.** A new message from someone else pops up as a small preview over the game for five seconds (a CSS animation that removes itself, so no timer; nothing is shown with motion off) and opens the chat when tapped; the chat has four one-tap quick replies. The reaction row already stays open between taps.
- **New deck "Getting to know you"** (id `getting-to-know`, 60 prompts: 33 truths and 27 dares, easy, medium and hard). Easy: favourites, festivals, childhood, home. Medium: family closeness, what a partner should be like, handling disagreement, habits. Hard: where to live, career and family balance, money, sharing the household, children, parents, deal-breakers. The dares are respectful and non-physical (tell, describe, plan, write three lines). Nothing is 18+, nothing about caste, religion or exact income. The library is now **10 decks and 660 prompts**.
- **Data-protection review (India's DPDP Act, 2023).** This is an engineering check against the Act's main duties, **not legal advice**; take real advice before a public launch or before running public rooms.

| Duty (DPDP Act) | Where we stand | Action |
|---|---|---|
| Notice and consent before processing | A nickname is typed by the person to take a seat; a photo is added only by choosing a file, and off by default (host switch) | Added a consent note beside the photo button; privacy page now lists every item kept (nickname, picture, chat in memory, seat key, browser ID) |
| Purpose limitation and data minimisation | No accounts, email, phone, location; IP addresses are not stored by the game (only a temporary in-memory counter); chat is memory-only | None |
| Storage limitation and erasure | Everything for a room is deleted when it closes (idle 30 min, empty 10 min, 15 min after a game, 12 h at most); photos can be removed by their owner or host | None; stated on the privacy page |
| Rights to access, correction and erasure | Nothing persists after a room closes; inside a room the person can change their nickname, avatar and photo | Stated on the privacy page |
| Children (under 18): verifiable parental consent, no tracking or targeted ads | We cannot verify age (guest-first, no accounts). No ads, analytics or tracking exist. 18+ content is behind a self-declaration | Privacy page asks under-18s to play with a guardian's agreement; photo note says the same. **Open risk:** a stronger design (age gate for the whole game, or photos only for attested adults) would be needed if the owner wants strict compliance |
| Contact for questions and grievances | Only the repository's issue tracker is listed | **Owner action:** publish a contact email or form for the Data Fiduciary and a grievance route (an email address was not added by me, because it is the owner's personal detail) |
| Breach notification | No personal data store exists beyond live rooms | Document an incident route in the runbook if a store is ever added |
| Cross-border processing | Vercel and Cloudflare process data outside India while a room is open | Disclosed on the privacy page; the Act allows transfers unless the government restricts a country |
| Public rooms with strangers (queued) | Raises the stakes: strangers, chat, photos, minors | Needs its own review before it is built: no photos and no 18+ in public rooms, host approval, reporting and removal |

- **Results as a card.** The game-over screen is now a card: a graffiti "Game over" (the same word drawn three times with offset theme colours and a slight tilt, paint-splat blobs behind it, all CSS), a trophy and the winner's avatar and name ("share the win" for a tie, "Nobody won this time" if nobody finished a prompt), and a ranking with medals. Places follow done count, then fewer passes, then fewer skips; equal players share a place (1, 1, 3). "Share results" draws a 1080 x 1350 PNG on a canvas in the theme's own colours (winner, ranking, turns played) and hands it to the phone's share sheet, or downloads it and copies the text on a laptop. The ranking logic lives in `resultsView.ts` and is unit tested.
- **Chat closes with the game.** Once the room is `ended`, the Chat and React buttons disappear on every device, the server refuses chat and reactions (`NOT_ALLOWED`) and no history is sent to someone who reconnects.
- **Turn defaults follow the game length.** Default is 6 turns (three each in the usual two-player game); 6 joins the choices (5, 6, 10, 15, 20, 30, 50). `limitsForTurns` picks skips (one per five turns) and passes (one per ten, rounded up), at least one of each: 5 or 6 turns give 1 skip and 1 pass, 10 give 2 and 1, 15 give 3 and 2, 30 give 5 and 3, 50 give 5 and 5. Picking the number of turns in the create wizard or the lobby fills both in; the host can still change them. The lobby shows "about N turns each".
- **Tests and checks:** unit tests for the preview helper, the chat script gained checks for the preview and the quick reply, content gates pass for 660 prompts; browser checks and audits are listed in the PR.

### M8i Hinglish for every prompt (built 2026-12-19 to 2026-12-20)
**Owner request:** every prompt in English and Hinglish, a language toggle above the question, and the choice saved as a setting ("why hinglish is not there still?").

- **Content.** Every one of the 660 prompts has a `hinglish` field beside `text`: Hindi written in Roman letters with common English words left as they are, the way friends text each other ("Tumhari playlist ka sabse embarrassing gaana kaunsa hai?"). Verbs use the "tum" form with commands and past tense, so they do not depend on the reader's gender; the matrimony deck uses the respectful "aap". Adult prompts keep the same frankness as their English line and nothing more.
- **Rules (schema, lint, blocklist).** `hinglish` follows the same text rules as `text` (12 to 180 characters, ends in . ? ! …). New lint rule `HINGLISH_SAME_AS_ENGLISH` stops an untranslated copy. The Hinglish line goes through the same banned, adult-only, contact and "a dare is not a question" checks as the English line, and a failure says "(Hinglish)". The blocklist gained Hindi and Hinglish terms (self-harm, violence, drugs, privacy, adult and contact words) and a new banned category `abuse` for Hindi slurs. The near-duplicate check stays on English only.
- **Delivery.** The snapshot's current prompt is now `{ id, text, hinglish, type }`; both wordings travel together for the current prompt only (the pool is still never sent), so switching language needs no round trip.
- **Choice.** `prefs.language` (`en` or `hinglish`, constants `PROMPT_LANGUAGE`) is a personal preference on this device, synced across tabs like the others and never sent to the server. A pill switch (English | Hinglish, `aria-pressed`) sits directly above the question card, and the same choice is in Preferences. One player can read Hinglish while another reads English in the same game. `turnView(room, me, language)` picks the text.
- **Checks.** Unit tests for the schema, both wordings in lint, the snapshot, `turnView` and the preference; the turn script has three new checks (a reader flips to Hinglish, nobody else's prompt changes, switching back restores English).
- **Owner review still needed:** the Hinglish was written by the assistant; spelling and tone (for example "tum" against "aap", "garm" against "hot") are the owner's call, and the wording is easy to change in one place per prompt (bump `rev`).

### M8j Answer options and text answers (built 2026-12-19 to 2026-12-20)
**Owner request:** where a question allows it, give options to pick (one or several); otherwise give a text box, so everyone can interact. **Owner decisions:** only the picked player answers, answers are deleted when the room closes, and an answer cannot be changed.

- **Behaviour.** Truths only; dares are unchanged. The picked player sees **Answer** instead of Done. It opens a bottom sheet with either a 140-character text box or two to four option cards (pick one, or pick up to N), the language switch, and **I said it out loud** for people who would rather talk. Sending ends the turn as done. Skip and Pass work as before.
- **Reveal.** Before the next spin every device shows "Zoya answered:", the answer and the question, in that reader's language. After the last turn the same block is on the results screen.
- **Content.** 46 truths across the ten decks have options in English and Hinglish (13 in "Getting to know you"); every other truth gets the text box. A prompt's optional `answer` field is checked by the schema (2 to 4 options of at most 28 characters) and by the lint (truths only, no two alike, the same word lists as prompt text).
- **Server.** New command `turn.answer { turnId, choices | text }`: the picked player or the device holding their seat, truths only, while the prompt is up. The shared `checkAnswer` rule runs on both sides. Typed text goes through the chat cleaner (no links or invisible characters) and the self-harm, minors and privacy word lists (`ANSWER_REFUSED`). The answer is stored only on the last result, so it is one field in a row that was already being written, the next turn replaces it, and it goes with the room.
- **Choices made while building.** A sheet rather than cards inside the game screen, because the no-scroll layout has no room for them. Typed answers work even when the host has turned chat off. Reactions are still one tap away through the React button.
- **Fixed in the same release (owner reports).**
  - The first players' colours were 22 degrees apart, so they all looked alike; colour slots now jump around the wheel.
  - When the spinner was also the picked player, the strip showed one picture twice as "X vs X"; it now shows one labelled "Spun and picked".
  - The two-word language toggle took too much room; it is now a small "EN | HI" pill with 44 px tap areas.
  - On phones "Start game" overlapped the chat, emoji and leave buttons in the lobby. The mobile audit gained an overlap check, which reproduces the bug on the old layout.
  - The host saw the same bright Spin button on every turn, so it felt as if the spin kept coming back to them. When it is someone else's turn the host's button now reads "Spin for Aman", in the quieter style.
  - Turns per game are now all even (4, 6, 10, 16, 20, 30, 50; 5 and 15 are gone), so two players always get the same number.
  - A long answer in the retro theme pushed Spin under the bottom bar on a 320 px phone; long answers now use smaller type.
- **Checks.** 830 unit and worker tests; browser checks for turns (29), answers (19, on a laptop and a 320 px phone), results, timer (15), pictures (16), spinner (35), chat (23) and lobby (41); the mobile audit and both accessibility audits clean.
- **Still open.** More option questions come with the "+50 prompts per deck" work. The Hinglish options need the owner's review like the rest of the wording.

### M8k Fresh prompts (built 2026-12-20)
**Owner request:** the questions did not feel like ones anyone wants to play. Make them funnier and more playful, in simple words that nobody has to look up, with more ways for others to join in, and keep the counts even.

- **What changed.** All 660 prompts have new English and Hinglish wording. Prompts are shorter (average 58 characters against 65, longest 80 against 112), lean on situations players recognise, and often ask the others to guess, vote or rate. 53 truths now offer tap options (46 before).
- **Even counts.** Every deck and 18+ pool has as many truths as dares in every level. "Getting to know you" swapped three truths for three dares (30 and 30).
- **Ids.** Rewritten prompts keep their id and bump `rev`; removed ids are not reused.
- **Lint fix.** The wildcards `kiss*` and `hug*` flagged "kissa" (Hinglish for a story) and "huge". Both now list the real word forms.
- **Still open.** The owner's review of the new wording, especially the Hinglish and the 18+ level.

### M8l Easy to play (built 2026-12-20)
**Owner request:** the game should be easy to play with no usability problems. **How:** one game played on two phone screens with a picture of every step, read by eye.

| Found | Fixed |
|---|---|
| "Aman joined" and "The game started" covered Spin, Pass, Done and the answer | Pop-ups sit at the top, at most two, and taps pass through them |
| They never went away in a busy game: each render passed a new callback, which restarted the 4 s timer | `useEffectEvent`, so only a newer pop-up restarts it |
| "Spinning…" shown before anyone had spun | "Nobody yet" until it spins |
| A second tap said only "Tap again" | "End game?" and "Leave?" |
| The host saw a bright "Done" under someone else's question | "Done for Aman", in the quieter style |
| The finished-turn tick drew at about 150 px instead of 32 | `max-w-8`, which the frame's `w-full` cannot override |
| Invite links showed a code box that pushed Join off the screen | The nickname comes first; "Use a different code" stays available |
| One deck card per row on phones, ten decks to scroll | Two per row |
| A new chat message preview sat over Pass and Done for 5 s, and was 38 px tall | It shows over the spinner, 44 px tall |
| The retro pixel font did not fit half-width deck cards or the answer sheet header on small phones | Those titles use the body face on phones |

- **Checks.** A new chat check keeps the room busy and confirms pop-ups still expire; it fails on the previous build.

### M8m More prompts (built 2026-12-20)
**Owner request:** there are too few questions; add 50 to every deck, and keep the counts even.

- **What changed.** Each of the 10 decks gained 26 truths and 24 dares, so the library went from 660 to 1,160. It is 26 and 24, not 25 and 25, because every level of every deck holds an even number.
- **Tap options.** 44 of the new truths offer them.
- **18+ pools** inside Friends Bold, Group Bold and Opposite-Gender Friends stay at 20. All 50 new Couples Bold prompts are 18+, because the whole deck is.
- **Gates.** The launch target rose from 60 to 110 a deck, so CI now fails if a deck shrinks. The blocklist and near-duplicate checks ran over old and new prompts together.
- **Still open.** The owner's review of the new wording, especially the Hinglish and the 18+ level.

### M8n Extra extreme (built 2026-12-20)
**Owner request:** a level beyond Extreme with more embarrassing questions in all the Bold decks, and bigger 18+ pools.

- **New level.** `extra-extreme`, shown as "Extra extreme", in Friends Bold, Group Bold and Couples Bold. Like the other levels it is ticked by default and the host can untick it.
- **Content.** 40 per Bold deck (20 truths, 20 dares). Friends Bold and Group Bold also get 20 adult ones each, so their 18+ pools are 40. Opposite-gender friends has no extreme level, so its 20 new adult prompts are hard.
- **Ceiling.** Extra extreme is more embarrassing, not more graphic: rule 6 of `content/GUIDELINES.md` applies unchanged.
- **Old tabs.** A page left open since before the release shows a blank chip for the new level until it is reloaded. Nothing else breaks, so the protocol version stayed at 1.
- **Still open.** The owner's review of the new wording, especially the Hinglish and the 18+ prompts.

### M8o Spinners and party (built 2026-12-21)
**Owner request:** more spinners, and a party theme of about three seconds with graffiti when a game ends. (The graffiti came with the results card in M8h.)

- **Spinners.** Arrow, rocket, mic and spoon join bottle, pen and wheel. They reuse the same colour classes, so all six themes style them without new CSS, and they all point the same way, so the result never depends on the drawing.
- **Party tune.** `src/features/party/fanfare.ts` synthesises it with Web Audio from a table of notes: no file to download, nothing to license.
- **When it plays.** Only when a game ends in front of you. A reload on the results stays quiet, and so does a browser that has not been tapped, because it would otherwise play the tune at a random later moment.
- **Preferences that now work.** The Sound, Volume and Vibration switches existed but did nothing. They now control the tune and a buzz when you are picked and when the game ends.
- **Limits.** iPhones have no vibration for web pages, and an iPhone on silent mutes the tune.

### M9a Performance and polish (built 2026-12-21)
**Owner request:** keep the game light on phones and laptops, make it look good, and make it easy to play.

- **Root cause of the shortfall.** Zod had crept back into every page: `src/config/env.ts` used it to check two URLs, and the status page used the health schema. That was about 30 KB gzipped of script on every page, which ADR-017 had already ruled out. Both now use small Zod-free checks (`isHttpUrl`, `isHealthResponse`).
- **A guard so it cannot return.** `src/config/zodFree.test.ts` walks the imports from `app/` and fails if any path reaches `zod`. It was seen to fail on the old code with two paths before the fix. A drift test keeps `isHealthResponse` equal to the Worker's schema.
- **Join page.** It read the query string, so the whole page was client-only and the static HTML was empty. The heading now sits outside the Suspense boundary, so the first paint no longer waits for the script.
- **Result** (Lighthouse, mobile, simulated throttling, median of 3, compressed local build): home 86 to 91, create 85 to 90, join 81 to 89, rules 91 to 92. First-load script per page fell by about 30 KB gzipped (home 224 to 195 KB). Scores vary by a few points between runs on the same build.
- **Polish.** The home and create deck grids use 3 columns on wide screens, so nine decks make three even rows instead of leaving one card alone. Every main screen was looked at on a 390 px phone and a 1280 px laptop; the mobile audit (498 visits) and the entry suite pass.
- **Still open.** The room page is still an empty page until its script loads (it needs the live connection anyway). Remaining cost is framework script on the main thread.

### M9b The host's own questions (built 2026-12-22)
**Owner request:** in the settings, ask whether the room wants custom questions or ready-made ones; players may add their own questions, and they are not saved in a database.

- **The setting.** "Questions": *Ready-made* (the decks, as before) or *Our own*. Changeable in the lobby, while paused and between turns. A new room always starts on ready-made; the remembered setup does not carry the choice over.
- **Who types them.** The host only (up to 40 per room, 4 to 160 characters, a truth or a dare). Links and blocked words are refused with the chat rules. The same question twice is ignored. This was my reading of "their question"; letting every player add questions is a possible extension.
- **Where they live.** On the room, in that room's own storage, and nowhere else (ADR-031). They go away with the room and are not in logs. Privacy page updated.
- **Who sees them.** Everyone sees the counts. Only the host's connection receives the list, so a dare stays a surprise until it is drawn.
- **Playing.** With "Our own", prompts come from the list (the deck and levels are ignored and hidden in the settings). A truth is answered in a text box. Nothing repeats until the list is used up. Hinglish shows the host's words (there is no translation). The game will not start, and the setting cannot be switched on mid-game, until the list has what the room needs: a truth and a dare, or just one kind when the room is truth-only or dare-only.
- **Checks.** 868+ unit tests, socket tests (a guest never receives the list), a persistence test, and a new browser suite `pnpm e2e:custom` (12 checks); lobby and turn suites still pass.

### M9c Usage numbers for the owner (built 2026-12-22)
**Owner request:** a way to see how many players played the game on which day, which emoji they use and which they do not, and how to check chats.

- **What is counted** (ADR-032): rooms (by mode), players who joined, games started and ended, seats at the table when a game starts, chat messages, reactions, and every emoji, split into reactions and emoji typed in chat. Days are India time; kept 90 days.
- **Where to see it.** `/admin` on the site (token typed each time, kept in the page's memory only) or the `curl` in runbook 16.7. It shows a per-day table, an emoji table and "reaction emoji nobody used".
- **Not done on purpose: reading chats.** Chat text is held in memory and is gone when the room closes, and the privacy page says so. Storing it so the owner could read it would break that promise to players and need a consent and retention rule. Counts of messages and emoji are provided instead. If the owner still wants to read messages, it is a separate decision (privacy page, consent and a short retention), not a quiet change.
- **Cost.** One call to the stats object per accepted change worth counting (a join, a game start or end, a chat message, a reaction). It is switched off with `STATS_ENABLED=false`, runs after the answer and never stops a game. It adds to the daily Durable Object request count, which matters only in the heavy scenario of the capacity plan.
- **Owner step needed:** set the `ADMIN_TOKEN` secret (runbook 16.7). Until then `/admin` says the numbers are not switched on.
- **Checks.** Unit tests for the report, the day boundary and emoji reading; Worker tests for the stats object, the token check and a real room feeding it (seen to fail with tracking off).

### M9d Open rooms (built 2026-12-23)
**Owner request:** when creating a group the host chooses whether outsiders may join; open rooms are listed; the join page offers "With a code" and "Random group".

- **Host.** "Who can join?" on the first step, for remote rooms: only people I invite (default) or anyone. Opening a room asks the host to confirm they are 18+ and offers "I approve each person" (on).
- **Stranger.** The join page lists open rooms (refreshed every 15 seconds) with a "Surprise me" pick, then asks for a nickname and the 18+ confirmation. With approval on, they wait; the host sees "Let in", "Not now" or "Block".
- **Listing** (ADR-033). A `DirectoryDO` keeps one row per listed room. A room is listed only in the lobby, with a free seat and the host online; rows expire after 35 minutes if a room disappears without saying so. `PUBLIC_ROOMS_ENABLED=false` empties the list and stops new open rooms.
- **Privacy review for strangers.** Adults only; never 18+ prompts; no photos; chat starts off; the list shows nickname, deck, turns, seats and code; blocking stores a hashed browser ID in that room only, and no IP address is stored. **Still open:** no in-game report button (the contact address added in M9e is the way to report), age is self-declared, and blocking is easy to get round.
- **Abuse limits.** At most 8 people waiting per room, 3 minutes each; a full room drops its oldest silent connection; 60 new connections a minute per address (IPv6 by /64). **Known limit:** someone deliberately leaving dozens of half-closed sockets could block one room; the proper fix is checking the seat token when the connection is opened.
- **Content in the same release.** The 40 Couples (Bold) "Extra extreme" prompts were rewritten to be openly sexual (guideline rule 6 updated); textbook Hindi was replaced across the decks and a word guard added; the deck rows now centre a short last row.
- **Checks.** Engine, Worker and client unit tests, and a browser suite `pnpm e2e:open` (10 checks, phone-sized).

### M9e Easier setup (built 2026-12-23)
**Owner requests** after playing the live game:

- **"Our own" did not work during a game.** The room refuses the switch while the list is empty, the question box only showed after the switch, and the switch was locked during a turn. Now the box opens first, the game switches when the list is ready, and the setting can change at any time; the card on screen stays.
- **"i" buttons** explain each game setting, by hover, tap or keyboard.
- **Home page.** Deck cards open the create page with that deck (`/create?deck=…`); the picture and the three "how it works" steps open it too.
- **Two-tap buttons** now turn red and say "Tap again to end" or "Tap again to leave". "End game?" looked unchanged.
- **Game over** has a Home button.
- **Words.** Passes are no longer described as unlimited; the rules page matches today's skips and re-spins; "Remote" says people can sit together.
- **Contact.** One contact address, in the footer and on the privacy page. The source code and system status links are gone. This also closes the "no grievance contact" gap noted for open rooms.
- **Checks.** An engine test (failed on the old rule) and `pnpm e2e:setup`, phone-sized.

### M9f Ask your own (built 2026-12-23)
**Owner request:** players should be able to give the picked player a question of their own, in groups too, replacing the one on screen. Owner decisions: anyone except the picked player, only once, no changes.

- The picked player still chooses truth or dare. Then everyone else sees **Ask your own**; the first question sent replaces the card (`turn.ask`).
- One per turn. It cannot be changed or skipped; passing still works. "Asked by …" shows under it.
- Same word rules as other typed text (no links, blocked words). Not kept after the turn.
- Host switch "Players can ask their own": on by default, **off in public rooms**.
- On a shared screen the host's device types it.
- **Checks.** `worker/engine/ask.test.ts` and `pnpm e2e:ask` (three phones).

### BRD change log (approved by the owner on 2026-12-16)
| # | Change | Reason |
|---|---|---|
| BRD-A1 | Theme presets go from **5 to 6**, adding **Bubble** | Your request |
| BRD-A2 | 18+ becomes a **room-level toggle**. Couples Bold stays adult-only, and adult prompt pools are added to Friends Bold, Group Bold and Opposite-Gender Friends, **in 18+ rooms only** | Your choice ("18+ room toggle") |
| BRD-A3 | **Game settings and personal preferences** become a defined feature (§7) | Your request |
| BRD-A4 | **Same-browser protection** (tab lock + device binding) | Your request |
| BRD-A5 | Two project documents, updated at every milestone | Your request |

---

## 1. Final system architecture
```mermaid
flowchart LR
  subgraph Devices["Player devices"]
    UI["Static Next.js app (output: export)<br/>Zustand store · 6 themes"]
    TAB["Tab guard<br/>Web Locks + BroadcastChannel"]
    RC["Realtime client<br/>WS · heartbeat · reconnect · clock sync"]
  end
  subgraph Vercel["Vercel Hobby (shared with your other projects)"]
    CDN["CDN only: prerendered HTML + assets<br/>0 functions · 0 image transforms"]
  end
  subgraph CF["Cloudflare Workers Free (dedicated to this project)"]
    W["Worker /v1 router<br/>origin allow-list · rate limit · code allocation"]
    subgraph DO["Room Durable Object (one per room)"]
      MEM["In-memory RoomState"]
      SQL[("SQLite: room + players")]
      ALM["Single alarm"]
      WSS["Hibernatable sockets + attachments"]
    end
    FB["Fallback: same static build on<br/>Workers static assets (free, unlimited) [C]"]
  end
  UI -->|"HTTPS"| CDN
  UI -.->|"if Vercel quota blocked"| FB
  UI -->|"POST/GET /v1/rooms"| W
  TAB --- RC
  RC <-->|"WSS /v1/rooms/:code/ws"| W
  W -->|"idFromName(code)"| DO
  MEM <-->|"write-through"| SQL
```
- **Server authority:** clients send intents only. The DO owns randomness, prompts, turns, timers and permissions.
- **One room = one single-threaded actor**, so there are no race conditions inside a room.
- **State is written to SQLite before every broadcast.**
- **No Redis, no external database,** and no use of Supabase, Neon or Upstash. That means **no contention with your other projects' free quotas**.

## 2. Technology stack
| Layer | Choice | Why |
|---|---|---|
| Web | Next.js App Router with **`output: 'export'`** (fully static), React 19, TypeScript strict | Meets the BRD. SEO pages are prerendered. **No Vercel Functions, middleware, image optimization or Analytics**, so we use the least of the shared Hobby quota. The same build can be deployed to Cloudflare. |
| Room URL | `/room?code=K7M2QX` (a static page plus a query parameter) | Works with static export and needs no rewrites. Whether rewrites cost function invocations is not stated by Vercel. |
| UI | Tailwind v4, shadcn/ui (restyled), **lucide-react**, **original inline SVG illustrations** | §6 |
| Animation | `motion` (LazyMotion), CSS/WAAPI, SVG spinners | Lightweight. No Three.js. |
| State / validation | Zustand; Zod in `shared/` | Small; one schema source for client and server |
| Appearance / toasts | next-themes, sonner | Theme switching without a flash; notices |
| Game server | Cloudflare Workers + SQLite-backed Durable Objects, Hibernation API, alarms | Server authority, persistence, ₹0 |
| Tests | Vitest, `@cloudflare/vitest-pool-workers`, Playwright (Chromium + mobile WebKit), axe-core, Lighthouse CI | Run at every phase (§14) |
| CI/CD | **Public GitHub repo** (Actions free on public repos **[C]**); Vercel Git integration; `wrangler deploy` from Actions | Commit and push at every step |

## 3. Persistence and recovery (Durable Object SQLite)
- **Memory first, write-through:** an accepted command is validated, applied to a copy, written to SQLite (usually **1 row**, the `room` row), swapped into memory, then broadcast. Output gates hold messages until the write is confirmed **[C; exact wording to verify at M2]**.
- **Not persisted:** presence (rebuilt from `ctx.getWebSockets()` plus attachments), heartbeats, clock pings, and Phase 2 chat (memory only; the BRD excludes permanent chat history).

```sql
-- (as built) the schema version lives in a one-row meta table: DO SQLite forbids PRAGMA user_version
CREATE TABLE IF NOT EXISTS room (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  code TEXT NOT NULL, epoch TEXT NOT NULL, version INTEGER NOT NULL,
  status TEXT NOT NULL,            -- lobby|playing|paused|ended
  mode TEXT NOT NULL,              -- local|remote|mixed (immutable)
  is_adult INTEGER NOT NULL,       -- 18+ room (immutable)
  host_id TEXT, settings_json TEXT NOT NULL, turn_json TEXT,
  used_prompts TEXT NOT NULL,      -- no-repeat list
  recent_cmds TEXT NOT NULL,       -- last 64 {cmdId,result} → idempotency survives eviction
  deadlines TEXT NOT NULL,         -- drives the single alarm
  created_at INTEGER NOT NULL, last_activity INTEGER NOT NULL, hard_expiry INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY, seat INTEGER NOT NULL, nickname TEXT NOT NULL, color TEXT NOT NULL,
  kind TEXT NOT NULL,              -- device|local
  controller_id TEXT,              -- local seat → controlling device
  token_hash TEXT, token_exp INTEGER,
  device_hash TEXT,                -- sha256(deviceId): one device seat per browser per room
  age_attested INTEGER NOT NULL DEFAULT 0,
  joined_at INTEGER NOT NULL, status TEXT NOT NULL, stats_json TEXT NOT NULL
);
```

- **Recovery:**
  1. The constructor runs `blockConcurrencyWhile`, which migrates the schema and loads the `room` and `players` rows.
  2. Presence is rebuilt from the socket attachments (max 16 KB each **[C]**).
  3. A missing room row means `ROOM_NOT_FOUND`.

  WebSockets stay connected through hibernation, while in-memory state resets **[C]**. A spin in progress survives because `startAt` and `revealAt` are absolute timestamps. On a forced deploy, sockets may drop **[C]**, and clients auto-resume.
- **If a write fails** (for example, the quota is exhausted), the command is rejected with `SERVICE_DEGRADED` and the state is unchanged, so memory and storage never diverge.
- **Expiry:** there is one alarm per object **[C]**, and each `setAlarm` costs 1 row written **[C]**. So the alarm is re-armed only by its own handler, never on every action.
  - Expire after: 30 minutes idle (lobby or paused), 10 minutes with no sockets, 15 minutes after the game ends, or 12 hours at most.
  - On expiry: broadcast `room.closed`, close sockets with 4002, `deleteAlarm`, then `deleteAll`.
  - Alarms run at least once with up to 6 retries **[C]**; the handler is idempotent.

## 4. Local and remote gameplay
| | **Local Group Mode** | **Remote Multiplayer** | **Mixed** (optional, after M10) |
|---|---|---|---|
| Devices | 1 shared screen | One per player | Several devices + local seats |
| Seats | Host adds 2–16 virtual seats | 1 device = 1 seat | Device seats + seats with `controller_id` |
| Who acts | The host device, for all seats | Each player; the host has overrides | Each device, for itself and its seats |
| Prompt `setting` filter | any + in-person | any + remote | any |
| Server authority | Yes | Yes | Yes |

Mode is fixed at creation. Local mode still runs through the server for one code path, recovery, and keeping adult text off the client, at a cost of about 1 socket.

## 5. Room lifecycle, turn rules, synchronization and contracts

### 5.1 Lifecycle
```mermaid
stateDiagram-v2
  [*] --> Lobby: POST /v1/rooms (creator = host)
  Lobby --> Playing: host starts (>= 2 seats)
  Playing --> Paused: host pauses / no eligible host
  Paused --> Playing: host resumes
  Playing --> Ended: host ends
  Paused --> Ended: host ends
  Ended --> Lobby: play again
  Lobby --> Expired: idle 30m / no sockets 10m
  Playing --> Expired: no sockets 10m
  Paused --> Expired: idle 30m
  Ended --> Expired: 15m
  Expired --> [*]: room.closed → 4002 → deleteAlarm → deleteAll
```

### 5.2 Turn state machine
```mermaid
stateDiagram-v2
  [*] --> AwaitingSpin
  AwaitingSpin --> Spinning: SPIN
  Spinning --> Choosing: revealAt reached
  Choosing --> Spinning: RE-SPIN (host, limit/turn, excludes previous target)
  Choosing --> Prompt: choose truth|dare
  Prompt --> Prompt: SKIP (new question, limit/turn)
  Prompt --> Resolved: DONE
  Prompt --> Resolved: PASS (always allowed, no penalty)
  Choosing --> Resolved: PASS
  Spinning --> Resolved: ABSENT (60s offline / host "skip turn")
  Choosing --> Resolved: ABSENT
  Prompt --> Resolved: ABSENT
  Resolved --> AwaitingSpin: next turn
```

### 5.3 Action rules
| Action | Meaning | Who | Default limit | Effect |
|---|---|---|---|---|
| **Done** | Challenge completed | Target, controller or host (local seats) | — | `done++` |
| **Pass** | Refuse the challenge | Target or controller | **Unlimited, no penalty** | `passed++`, shown neutrally; the host can hide it |
| **Skip** | Discard the question and draw another | Target or controller | **2 per turn** (0/1/2/3/5/∞) | New prompt of the same type |
| **Re-spin** | Select another player | Host, before the prompt is shown | **1 per turn** (0–3) | New spin, previous target excluded |
| *Absent* | Target offline | Auto after 60 s, or the host | — | `absent++` (not a pass) |

### 5.4 Synchronized spin
The server checks the command, then picks the target with a cryptographic random number generator. It computes `finalAngle = seatAngle + k·360 + jitter`, `startAt = now + 400 ms` and `revealAt`. It writes the result to SQLite and then broadcasts the snapshot. Every client animates to the **same angle** at `startAt`, adjusted by its clock offset, and late joiners fast-forward to the end. Theme skins change only the colors and decoration, never the geometry, so all six themes show the same result.

### 5.5 Reconnection
- Reconnect retries back off over 0.5 s, 1 s, 2 s, 4 s and 8 s (capped at 10 s, with jitter), and also fire on `online` and `visibilitychange` events.
- The reconnecting client sends `hello {resume:{playerId, token, epoch}, deviceId}` and receives the full snapshot.
- Unacknowledged commands are re-sent with the **same `cmdId`**.
- **Heartbeat:** a `"ping"` every 30 s while the tab is visible, answered by `setWebSocketAutoResponse` without waking the DO **[C]**. Measured at M0: these replies are **not** billed as requests **[C]**.

### 5.6 WebSocket contracts
- **Client → server:**
  - `hello`;
  - `time.ping`;
  - `room.updateSettings` (host; allowed in lobby, paused or AwaitingSpin; §7.1);
  - `seat.add`, `seat.remove`;
  - `player.kick`, `host.transfer`;
  - `game.start`, `game.pause`, `game.resume`, `game.end`, `game.playAgain`;
  - `turn.spin`, `turn.respin`, `turn.choose`, `turn.skip`, `turn.pass`, `turn.done`, `turn.markAbsent`;
  - `room.leave`;
  - Phase 2: `chat.send`, `reaction.send`, `player.nudge` (memory only).
- **Server → client (as built):** `welcome {playerId, token?, epoch, serverNow}` (the token only on first join), `snapshot {v, room, notices}` (full public state; current prompt only), `ack {cmdId, v}`, `error {code, message, details?, cmdId?}`, `time.pong {t, serverNow}`, `room.closed`. A kick is signalled by close code 4001.
- **Errors:** `ROOM_NOT_FOUND, ROOM_FULL, ROOM_EXPIRED, LATE_JOIN_DISABLED, AGE_ATTESTATION_REQUIRED, ALREADY_IN_ROOM, NICKNAME_INVALID, NOT_HOST, NOT_ALLOWED, INVALID_PHASE, STALE_TURN, SKIP_LIMIT, RESPIN_LIMIT, RATE_LIMITED, INVALID_PAYLOAD, PROTOCOL_OUTDATED, SERVICE_DEGRADED, INTERNAL`.
- **Close codes:** 4000 leave · 4001 kicked · 4002 closed · 4003 auth · 4004 replaced · 4005 join refused · 4006 hello timeout · 4008 abuse · 4009 outdated.
- **HTTP:** `POST /v1/rooms`, `GET /v1/rooms/:code` (status, mode, isAdult, counts; no nicknames), `GET /v1/rooms/:code/ws`, `GET /v1/health`.

## 6. UI/UX design system: 6 themes, icons and illustrations

### 6.1 Theme presets (each in light and dark, giving 12 token sets; M4 checks AA contrast automatically)
| Preset | Feel | Dark bg / primary / truth / dare | Light bg / primary / truth / dare | Radius · shadow | Fonts (OFL, self-hosted) |
|---|---|---|---|---|---|
| Modern Neon | Gradients, glow | #0B0B14 / #A855F7 / #22D3EE / #F43F5E | #F7F5FF / #7C3AED / #0891B2 / #E11D48 | 16 · glow | Sora / Inter |
| Minimal | Clean, spacious | #111113 / #EDEDEF / #60A5FA / #F87171 | #FAFAFA / #18181B / #2563EB / #DC2626 | 12 · hairline | Geist |
| Retro | Arcade | #1B1035 / #FFB000 / #00E5A0 / #FF4D6D | #FFF4D6 / #B45309 / #047857 / #BE123C | 4 · hard offset | Press Start 2P (headings) / Space Mono |
| Playful | Colorful, youthful | #1E1B2E / #FF7AB6 / #4ADE80 / #FB923C | #FFF7EC / #DB2777 / #15803D / #C2410C | 24 · soft color | Fredoka / Nunito |
| Classic | Elegant | #14110F / #C9A227 / #8FB3D9 / #D16A7E | #FAF7F2 / #8A6A00 / #2F5D8A / #8C1C3A | 8 · deep subtle | Playfair Display / Source Sans 3 |
| **Bubble** (new) | Glossy, floating, bouncy | #0E1430 / #7AA2FF / #5EEAD4 / #FF8FBF | #EAF6FF / #3B6CF6 / #0F9F8F / #E0457F | 28 / pill · inner highlight + soft halo | Baloo 2 / Quicksand |

**Bubble theme details:**
- Glossy surfaces use a radial-gradient highlight and an inset shadow.
- 8–12 CSS bubbles float in the background, animating `transform` only. They pause when the tab is hidden or motion is reduced.
- A "pop" micro-interaction plays on buttons and on the selection reveal.
- The spinner sits inside a bubble ring.
- For performance, **at most 3 `backdrop-filter` surfaces** are used (low-end Android), and the rest use pre-blended translucent colors.
- Contrast is checked on the composited colors.

**Shared rules:**
- Spacing uses a 4 px scale. Breakpoints are 640/768/1024/1280. Touch targets are ≥44 px.
- Motion levels are Full, Reduced and Off, and `prefers-reduced-motion` is respected. Spins last 2.5–4.5 s, with timing set by the server.
- Accessibility follows WCAG 2.2 AA: keyboard flows, `aria-live` announcements, and Truth/Dare always shown as **icon + label + color**.

### 6.2 Icons (Lucide, tree-shaken; exact names checked against the installed version at M4)
| Use | Icon | Use | Icon |
|---|---|---|---|
| Truth | `MessageCircleQuestion` | Dare | `Zap` |
| Friends Normal | `Smile` | Friends Bold | `Flame` |
| Couples Love | `Heart` | Couples Bold | `HeartHandshake` + **18+ badge** |
| Opposite-Gender Friends | `Users` | Group Normal / Bold | `PartyPopper` / `Flame` |
| Pen tool | `PenLine` | Bottle / Wheel tools | Custom SVG icons (in the same Lucide style) |
| Done / Pass / Skip / Re-spin | `Check` / `Hand` / `SkipForward` / `RotateCw` | Host / Kick / Away | `Crown` / `UserX` / `WifiOff` |
| Share / Copy / Settings | `Share2` / `Copy` / `Settings` | Theme / Motion / Sound | `Palette` / `Sparkles` / `Volume2` & `VolumeX` |

Sizes are 16, 20, 24 and 32 px with stroke 2 (1.75 in Minimal and Classic). Icon-only buttons always have an `aria-label`.

### 6.3 Illustrations (original, in-repo, theme-aware)
- **Set:**
  - landing hero (bottle spinning among friends);
  - 7 deck cover illustrations;
  - empty lobby ("waiting for friends");
  - Local mode "pass the phone";
  - age-gate illustration;
  - room expired or not found;
  - connection lost;
  - results celebration;
  - 404.
- **How they're made:** hand-authored **inline SVG React components** built from simple shapes. Their colors come from CSS variables, so they **adapt to all 6 themes and light/dark** automatically.
- **Budget:** each one is ≤8 KB gzipped and loaded lazily below the fold. Decorative ones are `aria-hidden`; meaningful ones have `role="img"` and a `<title>`.
- **No paid stock.** External CC0 art is allowed only after its license is confirmed and recorded in `public/illustrations/LICENSES.md`.

## 7. Game settings and personal preferences

### 7.1 Room settings (host-controlled, validated by the server)
| Setting | Options (default) | When it can change |
|---|---|---|
| Game mode | Local / Remote / Mixed* | At creation only |
| 18+ room | Off / On (**Off**) | At creation only |
| Category (deck) | 7 decks (Couples Bold needs an 18+ room) | Lobby, paused, between turns |
| Difficulty | One or more of the deck's levels (**all levels**) | Lobby, paused, between turns |
| Truth/Dare | Both (player chooses) / Truth only / Dare only (**Both**) | Lobby, paused, between turns |
| Selection | Random / Turn-wise (**Random**) | Lobby, paused, between turns |
| Avoid same player twice | On / Off (**On**) | Lobby, paused, between turns |
| Spinner tool | Bottle / Pen / Wheel / Arrow / Rocket / Mic / Spoon (**Bottle**) | Lobby, paused, between turns |
| Spin length | Short 2.5 s / Normal 3.5 s / Long 4.5 s (**Normal**) | Lobby, paused, between turns |
| Who can spin | Host only / Host + current player (**Host + current**) | Lobby, paused, between turns |
| Skips per player (whole game) | 0/1/2/3/5/∞ (**2**) | Lobby, paused, between turns |
| Re-spins per turn | 0–3 (**1**) | Lobby, paused, between turns |
| Max players | 2–16 (**8**; never below the current count) | Lobby |
| Late join | On / Off (**On**) | Any time |
| Show pass counts in results | On / Off (**On**) | Any time |
| Player photos | On / Off (**Off**) | Any time; turning it off deletes every photo |

"Between turns" means the `AwaitingSpin` phase. During a turn, the UI disables the controls and the server returns `INVALID_PHASE`. Every change is broadcast and announced to players ("Host changed the deck to Friends Bold").

### 7.2 Personal preferences (each device, `localStorage`, kept in sync across tabs with BroadcastChannel)
- Theme preset (6), appearance (light/dark/system), motion (full/reduced/off).
- Sound on/off and volume, haptics on/off (Vibration API where supported), text size (normal/large).
- **"Remember my last game setup"**, which pre-fills the create wizard, and the last nickname.

Changing these never touches game state.

**UI:** a SettingsSheet with two tabs, **Game** (editable by the host, read-only for others) and **My preferences**.

## 8. Curated question library (with the 18+ room toggle)
- **Library: 1,340 prompts** since M8n (480 at launch). **Long-term: 1,200+**, now passed. Quality comes before volume.

| Deck | Base prompts (everyone) | 18+ pool (18+ rooms only) | Total |
|---|---|---|---|
| friends-normal | 110 | — | 110 |
| friends-bold | 150 | 40 | 190 |
| couples-love | 110 | — | 110 |
| **couples-bold** | — | **150 (the whole deck is 18+)** | 150 |
| opposite-gender-friends | 110 | 40 | 150 |
| group-normal | 110 | — | 110 |
| group-bold | 150 | 40 | 190 |
| icebreakers | 110 | — | 110 |
| office-mates | 110 | — | 110 |
| getting-to-know | 110 | — | 110 |
| **Total** | **1,070** | **270** | **1,340** |

- **Levels:** the three Bold decks have a fourth level, **Extra extreme**, above Extreme.

- **Prompt format:** `{id, deck, type, difficulty, setting: any|in-person|remote, audience: all|adult, minPlayers, text, tags, rev}`.
- **Server rules:**
  - `audience: adult` prompts are drawn **only** when `room.is_adult` is set.
  - `couples-bold` can be selected only in 18+ rooms.
  - Adult text exists only in the Worker bundle.
- **CI quality gates:** schema, unique IDs, length 12–180 characters, banned-terms lint, near-duplicate detection (trigram Jaccard ≥0.75 fails), a balance report, and adult content only where it's allowed. Editorial rules live in `content/GUIDELINES.md`: consent, no coercion, nothing dangerous or illegal, and remote-friendly variants.
- **18+ UX:**
  - The create wizard has an "18+ room" toggle, off by default, with host attestation.
  - Joiners see an **18+ badge** and must attest before entering (enforced by the server).
  - In Local mode, the host attests for everyone at the screen.
  - Adult decks stay visible but are marked locked unless the room is 18+, so nothing is removed.
  - The wording says plainly that this is **self-declaration, not age verification**.

## 9. Free-tier capacity, including your other projects

### 9.1 Confirmed limits (official docs, fetched 2026-12-16)
| Item | Free limit |
|---|---|
| DO requests | 100k/day, including HTTP, RPC, WebSocket messages and alarms; incoming WebSocket messages count at 20:1; outgoing messages and protocol pings are free **[C]** |
| DO duration | 13,000 GB-s/day at 128 MB; objects eligible for hibernation pay nothing for idle time **[C]** |
| SQLite | 5M rows read/day, 100k rows written/day, 5 GB; `setAlarm` = 1 write **[C]** |
| Workers | 100k requests/day, Error 1027 when exceeded, resets 00:00 UTC (05:30 IST) **[C]** |
| **Workers static assets** | "**Free and unlimited**"; 20,000 files and 25 MiB per file **[C]**. Whether they count toward the 100k/day is not stated **[V]**. |
| Workers Logs | 0.5 GB/day, 7-day retention **[C]** |
| Vercel Hobby | 100 GB transfer, 1M CDN requests, 1M function invocations, 4 CPU-hours, 5k image transformations per month **[C]**. **No spend alerts on Hobby [C].** Vercel "can pause a Hobby team", and an exceeded feature stays blocked for **30 days** without resuming automatically **[C]**. Whether other projects are affected is **not stated** **[V]**, so we treat it as a team-wide risk. |

### 9.2 Shared-quota strategy (your other projects)
| Provider | Shared with your other projects? | This project's footprint | Protection |
|---|---|---|---|
| **Vercel Hobby** | **Yes** | Static export only: **0 function invocations, 0 CPU, 0 image transformations**. Only CDN requests and transfer are used. | **Budget: ≤25% of the monthly pool** (≤250k CDN requests, ≤25 GB). Fewer requests per visit (one sound sprite, 2 preloaded fonts, larger chunks, `immutable` caching). A manual usage check on the first Monday of each month, since Hobby has no alerts **[C]**. A **fallback runbook**: redeploy the same `out/` build to Cloudflare static assets within minutes, and point the link there if Vercel is blocked by this project or by any of your others. |
| Cloudflare Workers/DO | No (dedicated) | All realtime traffic | Keep this Cloudflare account for this project only. A new project here would share 100k requests/day. |
| Supabase / Neon / Upstash | Used elsewhere | **Not used here** | No contention |
| GitHub Actions | Public repo | CI on every push | Standard runners are free on public repos **[C]**; jobs are cached anyway |

### 9.3 Three scenarios (daily, [E])
**Unit costs [E]:**
- Per player-hour: about 9.6 DO requests (3 connections and 132 incoming messages, with heartbeats counted conservatively) and 3 Worker requests.
- Per room-hour: about 10 DO requests, about 130 rows written (260 conservative) and 2.5–25 GB-s.

| | Light | Normal | Heavy |
|---|---|---|---|
| Rooms × players × hours | 5 × 4 × 1 | 40 × 6 × 1.5 | 300 × 8 × 2 |
| Peak rooms / sockets | 2 / 8 | 10 / 60 | 60 / 480 |
| DO requests (limit 100k) | ~270 (0.3%) | ~4,300 (4%) | ~54,800 (**55%**) |
| Worker requests (limit 100k) | ~85 | ~1,400 (1%) | ~17,100 (17%) |
| Rows written, expected / conservative | 650 / 1,300 | 7,800 / 15,600 (≤16%) | 78k / 156k (**over limit ⚠**) |
| Duration GB-s, expected / conservative | 13 / 125 | 150 / 1,500 (≤12%) | 1.5k / 15k (**over limit ⚠**) |
| Vercel CDN requests/month: this project | ~9k (0.9%) | ~108k (11%) | ~1.08M (**over the entire pool ⚠**) |
| …against the ≤25% budget | ✓ | ✓ | ✗, so switch to the Cloudflare static fallback |

**Verdict:** Light and Normal fit comfortably, even with your other Vercel projects in the same account. Heavy goes past limits. The design degrades cleanly (`SERVICE_DEGRADED`, Error 1027 messaging, static fallback), and **no capacity is guaranteed**. M10 compares measured usage with these estimates.

### 9.4 When a limit is exceeded
- **Cloudflare:** operations fail until 05:30 IST. The UI shows "Server limit reached" and the state stays intact. There is no billing, because no card is on file.
- **Vercel:** the feature is blocked for 30 days and possibly the whole team **[V]**. The fallback runbook keeps the game, and your other projects, out of each other's way.

## 10. Security architecture
| Concern | Design |
|---|---|
| Server-authoritative state | Intents only; the server owns randomness, prompts, turns, timers and permissions |
| State recovery | Write-through SQLite, `blockConcurrencyWhile` reload, presence from attachments |
| Idempotency and duplicates | `cmdId` results are persisted in the same row write. `turnId` and phase guards apply. Clients ignore snapshot versions that aren't newer. |
| Races | DO input gates make each room single-threaded |
| Code collisions | `init()` on `idFromName(code)` is serialized per code, and a taken code means retry with a new one (up to 5 times). A per-creation **`epoch`** invalidates stale links and tokens. |
| Guest tokens | 128-bit; SHA-256 hash stored; sent only in the WSS `hello`; expires with the room (≤12 h); revoked on kick or leave; bound to `epoch` |
| **Same-browser protection** (best-effort) | **1. Tab lock:** `navigator.locks.request('tod:room:<code>', {ifAvailable:true})` lets only one tab per browser hold the room's socket. Other tabs show "Open in another tab — **Use here**", and Use here sends a BroadcastChannel `takeover` message so the old tab releases the lock. If Web Locks isn't available, a BroadcastChannel-only election takes over. **2. Device binding:** a random `deviceId` per browser (`localStorage`) is sent in `hello`. The server stores `sha256(deviceId)` and rejects a **second seat from the same browser in the same room** with `ALREADY_IN_ROOM`, offering "Continue as X" instead. **3. One socket per player:** a newer connection closes the older one (4004). **Documented limit:** a private window, another browser or cleared storage can bypass this, and real identity would need accounts, which the BRD excludes. Local seats are exempt by design. The device ID is random, isn't a fingerprint, and is deleted with the room. |
| Host promotion | 30 s grace, then the earliest-joined online device player (ties broken by seat). Explicit leave promotes immediately. If no device is online, the room pauses and the first to return becomes host. A returning old host becomes a normal player. Local seats are never host. In Local mode, a host disconnect pauses the room. |
| 18+ | `is_adult` is fixed at creation. Adult prompts and decks are checked on the server. Attestation is required in `hello`. Adult text is never in static assets. |
| Rate limiting | L1: the Worker binding, best-effort and loose because of shared mobile IPs (CGNAT) **[V Free]**. L2, exact in the DO: token bucket of 10/s with burst 20 (then 4008), 20 joins/min per room, sockets ≤ maxPlayers + 4, chat 1/s. L3, switchable: Turnstile plus a `CREATE_ROOMS_ENABLED` kill switch. |
| Input and web security | Zod on every frame and body; 4 KB frame cap; nickname rules. Strict CSP (`connect-src` limited to the Worker origin) and security headers set in `vercel.json`. Origin allow-list. |
| Privacy | No accounts, cookies or personal data; no stored IP addresses; room pages `noindex` |

## 11. Folder structure (single repo, single package)
```
truth-or-dare/
├─ app/                       # (marketing)/, rules/, privacy/, create/, join/, room/ (static; ?code=)
├─ src/
│  ├─ components/ui | shared/ # shadcn primitives; AppShell, SettingsSheet, ConnectionBanner
│  ├─ features/ room/ local/ game/ spinners/ settings/
│  ├─ illustrations/          # inline SVG components (theme-aware)
│  ├─ icons/                  # custom Bottle/Wheel icons + Lucide icon map
│  ├─ realtime/               # connection, heartbeat, reconnect, clock, commandQueue, tabGuard (Web Locks + BroadcastChannel)
│  ├─ stores/ (room, prefs) · theme/ (6 presets × light/dark) · lib/ · config/
├─ shared/                    # protocol (Zod), types, game rules/geometry, settings schema, catalog.generated.ts
├─ worker/
│  ├─ index.ts · room/RoomDO.ts · room/persistence.ts · room/alarms.ts
│  ├─ engine/ (pure reducer) · prompts/ · security/ (tokens, device binding, rate limits)
│  └─ wrangler.jsonc
├─ content/decks/*.json · GUIDELINES.md · blocklist.json
├─ scripts/validate-content.ts
├─ tests/e2e/ · public/ (sounds sprite, og image, illustrations/LICENSES.md)
├─ vercel.json (headers) · README.md
└─ docs/PROJECT.md · docs/INTERVIEW_GUIDE.md
```

## 12. Development roadmap (every step committed and pushed; every phase fully tested)
| M | Objective | Deliverables | Phase-gate tests (all must pass before merging) |
|---|---|---|---|
| M0 | Foundation | Public repo, scaffold, CI, Vercel (static export) + staging Worker, env validation, **[V] items resolved**, docs created | Health check, WebSocket echo, build, lint, typecheck |
| M1 | Pure engine | Protocol; reducer; action rules; random/turn-wise; promotion; seat permissions; **settings validation (§7.1)**; 18+ rules | Unit tests (≥90% engine coverage): all transitions, limits, guards, promotion edge cases, settings-phase rules |
| M2 | Room DO + persistence | SQLite, write-through, recovery, alarms, expiry, `cmdId` store, code allocation, tokens, **device binding**, rate limits | DO integration: evict and reload gives an identical snapshot; duplicate `cmdId` applied once; same-code collision; expiry `deleteAll`; write failure leaves state unchanged; `ALREADY_IN_ROOM` |
| M3a | Content system | Schema, lint, near-duplicate check, balance report, selector with setting and audience filters | CI fails on bad, duplicate or misplaced adult content |
| M3b | Launch content | 480 prompts + guidelines | All checks pass; manual review |
| M4 | Design system | **6 themes × light/dark (Bubble included)**, fonts, **icon map**, illustration framework, personal preferences | Contrast on 12 combinations; screenshot per theme; preferences persist and sync across tabs |
| M5 | Entry flows | Landing (hero illustration), create wizard (mode → 18+ toggle → nickname → deck → settings, pre-filled from preferences), join gate, age gate, rules/privacy, SEO | Lighthouse ≥90; end-to-end create/join; 18+ attestation enforced; deck lock in non-18+ rooms |
| M6 | Lobby + seats + tab guard | Player list, share, host controls, **Game settings tab**, SeatManager, **Web Locks/BroadcastChannel tab guard** | End-to-end: 3 contexts in sync; second tab shows "Use here"; same browser can't take two seats |
| M7 | Spinners | Bottle, pen and wheel with 6 theme skins; clock sync; motion levels | End-to-end: identical target and angle across contexts and themes |
| M8 | Turn loop | Action rules, between-turn settings changes, pause, absent, reconnect UX, state illustrations | End-to-end: socket killed mid-turn → resume; host promotion; Pass always available; settings blocked mid-turn |
| M9 | Results + polish | Results (celebration illustration), play again, sounds, haptics | End-to-end: play again keeps seats |
| M10 | Hardening | CSP/headers, axe audit, capacity test vs §9.3, **Vercel usage check + Cloudflare static fallback rehearsal** | All BRD §10 criteria; axe finds 0 serious issues; fallback deployed and working |

**Owner request, 2026-12-18 ("we want to give time as well"), confirmed and built as M8b (v0.8.1):** a **countdown timer for each prompt**, so a truth or dare cannot drag on. Owner answers: *the host decides when time runs out* and *Skip resets the clock*. Original design notes (kept for the record; see the M8b log for what was built):
- *Host setting* "Time to answer": Off, 30 s, 60 s, 90 s or 2 min (default Off), changeable between turns like the other turn settings; optionally a separate time for dares.
- *Server-owned:* a deadline stored with the turn and handled by the room's single alarm, so every device shows the same remaining time (computed from the server clock like the spinner) and a reload or reconnect does not reset it. The skip button does not reset the clock unless the owner wants that.
- *When time runs out (to decide):* either (a) the turn ends as "time up" and counts as a pass, or (b) everyone is told and the host decides (Done or Pass). Default proposal: (a) after a short grace of a few seconds, with a notice to everyone.
- *UI:* a ring or bar with the number of seconds, colour change in the last 10 seconds, text for screen readers at a few checkpoints rather than every second, and reduced-motion friendly (no pulsing).
- *Tests:* engine tests for the deadline, skip, pause (the clock pauses and resumes with the game) and host change; a real-browser check that two devices show the same time left and that time-up ends the turn.

**Owner request, 2026-12-18 ("assign both the people images or avatar while we spin"): built as M8c (v0.8.2):** preset avatars by default, optional photos, and a strip showing the spinner and the picked player.

**Owner request, 2026-12-18 (after M8 and the player pictures): question text in English and Hinglish, chosen by each player.** Hinglish means Hindi written in Roman letters. Design to confirm with the owner:
- *Per player, not per room:* a personal preference "Question language" (English or Hinglish, maybe "Both") in My preferences, so two friends in one room can read different languages. The server sends the current prompt in both languages; the client shows the chosen one. Only the current prompt is ever sent, as today, and adult text still exists only in the Worker bundle.
- *Content:* every one of the 480 prompts needs a Hinglish version (`textHinglish` beside `text`, same id and rules). The content gates apply to both: schema, length 12 to 180, banned terms, near-duplicate check, adult text only where allowed, and a new gate that fails when either language is missing. Natural wording, not word-for-word translation; owner review of the Hinglish wording is needed in the same pass as the English review.
- *Not in scope:* translating the interface (buttons and headings stay English) unless the owner asks.
- *Tests:* a prompt with only one language fails CI; the snapshot carries both texts for the current prompt; the preference persists and syncs across tabs; both languages render in every theme without overflow on a 320 px phone.

**Owner request, 2026-12-18 (planned for the last module, M10; results screen basics land in M9):** a **shareable result card** in the style of Ludo King's win screen, so players post it and bring new users. After the game ends, the results page shows the winner and the ranking with how much each player won, with the Truth or Dare logo and branding, and a **Share** button that produces a picture (and a link to the site) for any app. Working notes, to confirm with the owner before building:
- *How much they win* needs a scoring rule, because the product has none yet. Candidate: points from the per-player stats the engine already keeps (done, passed, skipped, absent), for example Done = 1 point with a "Truth Master / Dare Devil" style title per player. Needs an owner decision (it also affects the M9 results screen).
- *Image:* generated in the browser (SVG or canvas to PNG, original art and the app logo, theme-aware, 1080 x 1350 for stories and 1200 x 630 for link previews), shared with the Web Share API with files where supported, and a download button as the fallback. No server, no paid service, no image storage.
- *Privacy and safety:* nicknames only; no prompt text (never any 18+ text), no room code or invite link on the card, a plain "Play free at <site>" call to action; the host can hide names ("share without names"). Same wording rules as ADR-014.
- *Growth hooks:* a short link to the landing page, Open Graph preview unchanged, and a "Play again with these friends" button on the results page.
- *Tests:* card renders for 2 to 16 players, long names, ties and every theme; the exported image has the expected size and is not blank; Share falls back to download without Web Share.
| Opt. | Mixed mode UI | Per-device seat manager | End-to-end: 2 devices + 2 local seats |
| P2 | Social | P2-1 chat (memory only) · P2-2 reactions · P2-3 notifications | Each with its own end-to-end tests and flood/abuse tests |
| P3 | Advanced | P3-1 voice/video spike (TURN costs; go/no-go) · P3-2 animations · P3-3 profiles (new database/auth decision) · P3-4 statistics | Decided per item |

## 13. Git and delivery workflow (your request: commit and push at every step)
- **Repo:** a **public** GitHub repo, created at M0 **only after your go-ahead**. `.gitignore` covers `.env*`, `.wrangler`, `node_modules` and `out`. **No secrets are ever committed**: the Cloudflare token lives only in GitHub Secrets.
- **Branches:** `main` is always deployable. Each milestone has its own branch, `m<N>-<slug>` (for example `m2-room-do`).
- **Every step = 1 commit + push.**
  - Each commit runs `pnpm verify` first: typecheck, lint, unit tests and content validation.
  - Commits use Conventional Commits (`feat(engine): add skip limit per turn`), with the agreed attribution line.
  - CI runs on every push.
- **Phase gate (end of each milestone):**
  1. Run the full suite: unit, DO integration, Playwright end-to-end (Chromium + mobile WebKit), axe, Lighthouse CI, bundle budget, and a real-phone smoke test from M5 onward.
  2. Update `docs/PROJECT.md` (status + change log) and `docs/INTERVIEW_GUIDE.md` (new learnings).
  3. Open a PR, merge to `main` (merge commit), tag `v0.<N>.0`. The merge deploys production directly (single environment, ADR-015), so steps 1–2 are the only gate.
  4. Only then start the next milestone.
- **Failure rule:** a red test blocks the push to `main`. It's fixed on the milestone branch, never skipped.

## 14. Testing strategy (applied at every phase)
| Layer | Tool | What it proves |
|---|---|---|
| Unit | Vitest (seeded RNG, fake clock) | Engine rules, selection fairness, settings validation, spin geometry |
| DO integration | vitest-pool-workers | Persistence, recovery, idempotency, alarms, expiry, device binding, adult enforcement |
| Content | validate-content | Schema, duplicates, balance, adult placement |
| End-to-end | Playwright, 2–4 contexts, mobile emulation | Synchronized spins, reconnects, tab guard, host promotion, settings sync, every theme |
| Accessibility | axe-core in Playwright | 0 serious issues |
| Performance | Lighthouse CI + bundle budget | Landing ≥90; JS ≤90 KB landing / ≤180 KB room |
| Manual | Phone checklist | Android Chrome + iOS Safari, sleep/wake, network switch |

## 15. Risks and mitigations
| Risk | Mitigation |
|---|---|
| **Shared Vercel Hobby quota**: your other projects, or this one, trigger a 30-day block | Static export (0 functions/CPU/images), ≤25% budget, monthly check, rehearsed Cloudflare static fallback |
| SQLite writes in heavy use | One row per change, no presence or chat writes, alarm re-armed only by its handler, `SERVICE_DEGRADED` path |
| Heartbeats dominate DO requests | Auto-response pings, paused when the tab is hidden, 45 s if needed, billing verified at M0 |
| Same-browser bypass (incognito) | Documented as best-effort; strong identity would need accounts (out of BRD scope) |
| Minors and 18+ content | Server-enforced attestation, immutable flag, no adult text in static files, honest wording, locked-deck UI |
| Bubble/glass effects slow on low-end phones | ≤3 blur surfaces, transform-only motion, reduced-motion defaults |
| Cloudflare free-tier changes | Pure engine; adapter swap to a Node `ws` server as a fallback |
| Content quality | Guidelines, CI lint and near-duplicate checks, 480 curated prompts, then growth |
| Inconsistent Cloudflare docs (1 GB vs 10 GB per object) | Rooms use about 50 KB |

## 16. Runbooks

### 16.1 Environments and configuration
There is **one deployed environment: production** (ADR-015).

| Where | Web | Realtime | Notes |
|---|---|---|---|
| Production (the only deployment) | Vercel Production (`*.vercel.app`) | `tod-realtime` (`*.workers.dev`) | Strict `ALLOWED_ORIGINS`, dev routes off |
| A developer machine (not an environment) | `next dev` | `pnpm dev:worker` (local Durable Objects) | Local-only overrides: `.env.local` and gitignored `worker/.dev.vars` (examples are committed); no cloud account needed |
| Automated tests (not an environment) | Vitest | Workers runtime via miniflare | Test-only var overrides in `vitest.config.mts` |

- **Web variables (public only, no secrets):** `NEXT_PUBLIC_REALTIME_URL`, `NEXT_PUBLIC_SITE_URL`.
- **Worker variables:** `ALLOWED_ORIGINS`, `ENABLE_DEV_ROUTES` (always `false` when deployed), later `MAX_PLAYERS_HARD_CAP`, `ROOM_TTL_*`, `RATE_*`, `CREATE_ROOMS_ENABLED`. The Worker needs **no secrets**.
- **Risk of a single environment and how it is covered:** there is no pre-production soak, so every change is gated by the full test suite and a green CI before merge, the pre-commit hook, and production smoke checks after deploy. Rollback: `wrangler rollback` for the Worker and Vercel "instant rollback" (promote the previous deployment) for the site.
- **Only secret:** `CLOUDFLARE_API_TOKEN` in GitHub Actions secrets (scoped to this Worker). **Never commit secrets.**
- Every variable is validated with Zod at startup. A missing one fails the build, not the user.
- **HTTPS/domain:** automatic TLS on both default domains. A custom domain is optional (about ₹700–1,200 a year) and is not needed.

### 16.1a Local checks added at M5
- `pnpm dev:worker` then `pnpm build` and `pnpm serve:build` (port 4173) or any static server on 127.0.0.1:3000, then `pnpm e2e:entry` runs the real-browser entry checks (the local Worker allows `http://127.0.0.1:3000` through `worker/.dev.vars`).
- `pnpm audit:a11y` runs axe over every theme, mode and screen. `pnpm og:generate` rebuilds the share image.
- Stop the servers afterwards: stopping `npx` can leave the child Node or `workerd` process holding the port.

### 16.2 Deploy
1. Merge to `main` (after the phase gate, §13).
2. Vercel builds the static export automatically.
3. GitHub Actions (job `deploy-worker`, `main` only) runs `wrangler deploy` for the Worker.
4. Smoke test: `GET /v1/health`, then create a room and join it from a second device.

### 16.3 Monthly quota check (first Monday of the month)
Vercel Hobby has **no usage alerts [C]**, and the quota is shared with the owner's other projects, so check manually:
1. Vercel → Usage: record CDN requests, transfer, function invocations and image transformations for the whole team.
2. This project's budget is **≤25% of the pool** (≤250k CDN requests, ≤25 GB). If it is over, or the team total is above 70%, run the fallback (16.4).
3. Cloudflare → Workers & Durable Objects: record the daily peaks of requests, SQLite rows written and duration. If any peak is above 60% of its limit, investigate (heartbeat interval, write coalescing).
4. Note the numbers in the status table and in the interview guide's key-numbers sheet.

### 16.4 Vercel fallback: serve the static site from Cloudflare
1. Run `pnpm build` (static export to `out/`).
2. Deploy `out/` as Worker static assets (free and unlimited asset requests **[C]**; 20,000 files and 25 MiB per file).
3. Switch the share links (`NEXT_PUBLIC_SITE_URL`) and `ALLOWED_ORIGINS` to the new origin, then redeploy the Worker.
4. Rehearsed once at M10, so it is known to work.

### 16.5 Incident handling
| Symptom | Likely cause | Action |
|---|---|---|
| "Server limit reached" in the app | Cloudflare daily quota hit (resets 05:30 IST) | Wait for the reset; check which quota; raise coalescing; if abuse, set `CREATE_ROOMS_ENABLED=false` |
| Error 1027 on create/join | Workers 100k requests/day exceeded | As above |
| Whole site unreachable | Vercel feature blocked | Run 16.4 |
| Players cannot join | Room expired or full, or origin mismatch | Check `GET /v1/rooms/:code` and `ALLOWED_ORIGINS` |
| Abuse or spam | Bot creating rooms | Enable Turnstile or the kill switch (both off by default) |

### 16.6 Backups
There is no user data to back up: rooms are temporary by design. The code and the prompt content live in git (public GitHub repo). `content/` changes are reviewed through pull requests.

### 16.7 Monitoring
Workers Logs (structured JSON: room code, event, latency; routine events sampled at 10%, errors at 100%; 0.5 GB/day free **[C]**), the Cloudflare and Vercel dashboards, and `GET /v1/health`. No paid monitoring.

**Usage numbers (M9c, ADR-032).** A `StatsDO` object keeps daily counts (India time, 90 days): rooms, players joined, games started and ended, players in games, chat messages, reactions and each emoji (reaction and typed in chat). Counts only: no words, names or room codes. To read them: open `/admin` on the site and type the token, or `curl -H "Authorization: Bearer <token>" "https://tod-realtime.truth-or-dare.workers.dev/v1/admin/stats?days=14"`. **One-time setup by the owner:** pick a random token of at least 32 characters and run `pnpm exec wrangler secret put ADMIN_TOKEN --config worker/wrangler.jsonc` (or add it in the Cloudflare dashboard under the Worker's settings, Variables and Secrets). Until it is set the route answers 404. Rotate it the same way. `STATS_ENABLED=false` in `worker/wrangler.jsonc` stops all recording. **Chat text is deliberately not stored**: the privacy page promises it vanishes with the room.

### 16.1b Local checks added at M6
- With `pnpm dev:worker` running, build against it (`NEXT_PUBLIC_REALTIME_URL=http://localhost:8787 NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000 pnpm build`, after `rm -rf .next out`), then run `pnpm e2e:lobby`, `pnpm audit:mobile` (screenshots go to `%TEMP%\mobile-audit`) and `pnpm audit:a11y:rooms`. The scripts serve the build on port 3000 themselves, so nothing else may hold that port.
- Scripts must call `process.exit`; a script left running keeps its static server and port.

### 16.1c Local checks added at M7
- `pnpm e2e:spinner` (same setup as `e2e:lobby`: local Worker, clean build against it) checks that bottle, pen and wheel show the same result on devices with different themes and motion settings. It needs port 3000 free and about two minutes.

### 16.1d Local checks added at M8
- `pnpm e2e:turn` (same setup as `e2e:lobby`) plays full turns with three browsers, including a dropped connection and a host who leaves. About three minutes. Run `e2e:spinner`, `e2e:lobby`, `e2e:entry` and `e2e:turn` one after another: they all use port 3000.

### 16.1f Local checks added at M8f
- `pnpm e2e:results` (same setup as `e2e:lobby`) plays a 5-turn game with two browsers to its end and checks the results screen.

### 16.1e Local checks added at M8e
- `pnpm e2e:chat` (same setup as `e2e:lobby`) uses two browsers to check messages, the unread badge, muting, the host switch and reactions. Run it after the other e2e scripts; they all use port 3000. `AUDIT_SCENES="chat|reaction" pnpm audit:mobile` visits only the chat scenes.

## 17. Architecture decision records (ADRs)
| ADR | Decision | Why | Consequence |
|---|---|---|---|
| 001 | Game server = Cloudflare Workers + one SQLite-backed Durable Object per room | Server authority and a single-threaded actor per room, free tier, no cold-start sleep | Second vendor besides Vercel |
| 002 | No Redis | Presence, pub/sub, turn coordination and sessions are all handled inside the Durable Object | No extra vendor, quota or failure mode |
| 003 | No external database; rooms persist in DO SQLite and are deleted on expiry | The BRD has no accounts, history or leaderboards | Nothing to back up; Supabase/Neon/Upstash are untouched |
| 004 | Prompts are JSON files in git, bundled into the Worker | Reviewable, versioned, adult text never in static assets | Content changes need a deploy |
| 005 | Raw WebSockets with the Hibernation API (no Socket.IO, no PartyKit) | Native to Durable Objects; zero client library; idle rooms cost nothing | Reconnect logic is ours |
| 006 | Full-snapshot sync with a version number | Idempotent, no gap detection; outgoing messages are free | Slightly larger messages |
| 007 | Pure engine reducer with injected `now` and `rng` | Deterministic tests; portable to another host | Thin DO adapter |
| 008 | Single repo, single package, a `shared/` folder | No monorepo overhead | — |
| 009 | Six themes as CSS-variable presets plus next-themes for appearance | Theme switching never touches game state | Contrast checked for 12 token sets |
| 010 | Alarms, never timers, in the Durable Object | `setTimeout` prevents hibernation | One alarm drives all deadlines |
| 011 | Static export on Vercel (no functions, middleware, image optimization or Analytics) | Smallest footprint on the Hobby quota shared with other projects | Room link is `/room?code=` |
| 012 | Write-through persistence with `cmdId` results stored in the same row write | Recovery and idempotency across eviction | One row write per accepted command |
| 013 | Same-browser protection: Web Locks + BroadcastChannel tab guard + device binding | Stops one browser acting as two players, within guest-first limits | Best-effort only |
| 014 | 18+ as an immutable room-level flag, enforced on the server | Adult content stays available but inaccessible to non-18+ rooms | Self-declaration, not age verification |
| 015 | **Single deployed environment (production)**: no staging, no preview deployments, one Worker config | Owner decision. Fewer moving parts, fewer variables, no environment drift, less quota use | No soak before production; mitigated by the CI gate, rollbacks, and local/test-only overrides that are not environments. Dev-only routes are code-gated and always off when deployed |
| 016 | **No magic strings**: all identifiers come from `as const` objects, used as `CONSTANT.KEY`, enforced by ESLint | Owner rule. Typos become compile errors, renames are one-line, and the wire values stay stable | A little more import ceremony; enum-like objects must be kept in sync with Zod schemas (Zod 4 accepts them directly) |
| 017 | **Zod-free client:** the browser imports no Zod; shared defaults and rules live in small Zod-free modules, with drift tests against the real schemas | Zod cost about 30 KB gzipped on every page | Some rules exist twice (client and server); the drift tests guard them |
| 018 | **Theme character through decoration layers, never colours:** backdrops, shapes and title styles are CSS layers using masks, pseudo-elements and shadows, and never set `background-color` | Owner feedback at M5; keeps tokens and the AA contrast gate authoritative | A little more CSS; motion layers must honour Reduced and Off |
| 019 | **Tab guard = Web Locks queue with steal, BroadcastChannel election as fallback:** the active tab holds `tod:room:<code>`; other tabs queue a waiting request and are promoted automatically; "Use here" steals the lock | The lock is released by the browser when a tab dies, so there is no heartbeat or stale-owner problem; the queue gives automatic promotion for free | Best-effort only (another browser or a private window bypasses it, ADR-013); the fallback needs a 250 ms election wait |
| 020 | **Mobile is a tested property, not a review item:** `audit:mobile` fails on overflow, small tap targets, small fields and text, and a bad viewport meta, across six sizes and the stress screens in all themes | Owner request that every scene be mobile friendly; manual checking does not scale to 30 screens x 6 sizes x 6 themes | The audit needs a local Worker and a local build, so it is a manual gate (like Lighthouse), not part of CI |
| 021 | **A spin is a pure function of the server's plan and the server clock:** no animation state is kept per device; frames are computed from time, and the final angle is the server's exact value in every tool, theme and motion level | Late joiners, reloads and sleeping tabs show the same picture with no catch-up logic; themes and tools cannot disagree about the result | The client needs a reasonable clock estimate (min-round-trip offset from M6); clients differ by the clock error (measured under 700 ms) |
| 022 | **Turn buttons come from one pure function (`turnView`) that mirrors the server's rules; the server stays the only authority** | One tested place decides who sees Truth, Dare, Done, Skip, Pass, Re-spin and Skip-absent, so screens cannot drift from the rules, and the 11 tests read like the rulebook | A rule change needs both the engine and `turnView` updated; a failed command shows plain text instead of silently doing nothing |
| 023 | **The prompt clock is an absolute server time that the reducer freezes and thaws around every pause; at zero the host decides** | Owner decision (no automatic pass). One mechanism for every way a room pauses; a late alarm cannot let a command through that the clock should have stopped | The host may Pass for a player only after time is up; a timer-less room is unchanged (all fields null) |
| 024 | **Pictures are an index plus a tiny cached thumbnail, never part of the snapshot:** a preset avatar index and a photo version travel in snapshots; the 96 px JPEG lives in its own SQLite table and is fetched over a cached HTTP path | Free tier: snapshots go to every player on every change, so even a few KB of picture data would multiply; a versioned URL lets the browser cache each picture for good | Photos are not moderated automatically (documented, host switch, host removal, deleted with the room); anyone with the room code and a player id can read a photo |
| 026 | **18+ options are hidden unless the page is opened with a private query parameter** | Owner decision: people who do not want 18+ must see an ordinary page | Discoverability only, not access control; all enforcement stays on the server |
| 025 | **Ending a game closes the room (switchable):** the Worker deletes the room and closes every socket with 4010 as soon as the state becomes ended | Owner decision: end game should exit everybody from every device. It also frees the free-tier storage at once | No in-room results or play-again until M9 decides; one constant (`CLOSE_ROOM_WHEN_GAME_ENDS`) restores the old behaviour |
| 027 | **Chat is memory-only in the room's Durable Object, relayed and never stored; reactions are fire-and-forget** | Free tier: SQLite rows written are the tightest limit (100k a day), the BRD excludes chat history, and a message that arrives late is worse than one that is missing | History can vanish when the object is evicted; the sender must wait for the echo to know a message went through; no moderation beyond filters, rate limits and per-player mute |
| 029 | **Every prompt carries both wordings; the reader's device picks one:** `text` and `hinglish` travel together for the current prompt, and the language is a per-device preference | Owner decision: any player can switch for themselves, above the question. No round trip on switching; the pool is still never sent; a game can mix readers | A prompt message is about 100 bytes larger; two wordings per prompt to review and keep in step; the Hinglish blocklist must be kept as carefully as the English one |
| 030 | **An answer is part of the turn's result, not a chat message:** one validated `turn.answer` command ends the turn, and the answer rides on the last result in the snapshot | Only one player answers and cannot edit it (owner decisions), so there is nothing to collect, tally or order | No new table or extra write path; the answer lasts until the next turn's result replaces it, so a late joiner sees only the latest one |
| 031 | **The host's own questions live in the room, not in a database:** a `customQuestions` list on the room state (a `custom_json` column in that room's own SQLite, schema v3), host-only to add or remove (`question.add`, `question.remove`), deleted with the room. The shared snapshot carries counts only; the host's own copy carries the list | The owner asked for custom questions that are not saved in a database. Room storage is already wiped when the room closes, and keeping it there means a server restart mid-game does not lose the list. Players never see a dare before it is drawn. Not chosen: memory only (a restart would empty the list mid-game), and any store outside the room |
| 032 | **Usage numbers are counts in their own object, never content:** `StatsDO` (SQLite, one row per day, metric and key), fed by `RoomDO` with `waitUntil` and swallowed errors; read through a bearer-token route that does not exist until the `ADMIN_TOKEN` secret (32+ characters) is set | The owner asked how many players play each day, which emoji are used and how to check chats. Counts answer the first two without storing anything personal. Chat text is not stored because the privacy page promises it is never saved, and reading people's messages needs their knowledge and a retention rule. Not chosen: Workers Analytics Engine (needs a paid plan to query on our terms), a database outside Cloudflare (new vendor, new quota), logging chat to Workers Logs |
| 033 | **Open rooms are listed by one directory object that rooms push to; nothing about them lives in a database outside Cloudflare.** A room publishes or removes its own row after each change; the list is read by the join page. Joining with approval is a request held in the room, not a seat | The owner wants strangers to find a game. Durable Objects cannot be enumerated, so a directory is needed. Pushing from the room keeps one source of truth, and a lost update only leaves a stale row until it expires. Requests are not seats, so nobody unapproved receives a snapshot, chat or prompts. Not chosen: polling every room, storing IP addresses to make blocks stick, 18+ or photos among strangers |
| 028 | **A game has a fixed length and ends by itself with results; passes are rationed like skips** | Owner decisions: no infinite games, and unlimited passes make the game pointless | Natural endings keep the room open for 15 minutes (host End game still closes it at once); an old room without `totalTurns` reads the default of 15 |

## 18. Glossary
- **Durable Object (DO):** a Cloudflare Workers object with one instance per ID, its own storage, and single-threaded execution. Here: one per room.
- **Hibernation:** a WebSocket-serving DO is evicted from memory while its sockets stay connected, and wakes on the next event. Idle time costs nothing.
- **Alarm:** a scheduled wake-up for a DO; one per object.
- **Snapshot:** the complete public room state, with a version number, broadcast after every change.
- **cmdId:** a client-generated ID that makes a command idempotent.
- **epoch:** a random value created with each room, which invalidates old links and tokens if a code is reused.
- **Local seat:** a virtual player on a shared screen, controlled by a device.
- **Tab guard:** the Web Locks + BroadcastChannel mechanism that allows one active tab per room per browser.
- **[C] / [E] / [V]:** confirmed / estimated / to verify.

## 19. Decision log (approved by the owner with plan v1.2 on 2026-12-16)
All items below were approved as written. For D11, the primary host stays Vercel with a budget and a rehearsed Cloudflare fallback; making Cloudflare the primary host remains an open option if the shared Vercel quota becomes a problem.
- **D1. Persistence:** memory with write-through to SQLite, recovery as in §3, expiry after 30 min idle, 10 min empty or 12 h.
- **D2. Action rules:** Pass is unlimited with no penalty; Skip 2 per turn; Re-spin host-only, 1 per turn; Absent after 60 s.
- **D3. Local mode** runs through the server. **Mixed mode** has its data model in the MVP and its UI after M10.
- **D4. Mode and 18+ flag are fixed at creation.**
- **D5. 18+ scope:** Couples Bold is adult-only, plus 20-prompt 18+ pools in Friends Bold, Opposite-Gender Friends and Group Bold. **Launch library of 480 prompts.**
- **D6. Bubble theme** added, for **6 themes** (BRD amendment).
- **D7. Icons:** Lucide plus 2 custom tool icons. **Illustrations:** original in-repo SVGs; external CC0 only with a license record.
- **D8. Settings matrix** (§7.1), including the new "spin length" and "who can spin" options, plus personal preferences that remember the last setup.
- **D9. Same-browser protection:** Web Locks + BroadcastChannel tab guard + device binding, documented as best-effort.
- **D10. Frontend is a static export on Vercel**, with room links as `/room?code=`.
- **D11. Shared Vercel budget of ≤25%**, a monthly manual check, and a rehearsed **Cloudflare static fallback**. Alternative: make Cloudflare static assets the primary host so this project is fully isolated from your other Vercel projects.
- **D12. Public GitHub repo**, a branch per milestone, **commit and push at every step**, and a full test gate before each merge and tag.
- **D13. Two documents:** `docs/PROJECT.md` (master) and `docs/INTERVIEW_GUIDE.md`, both updated at every milestone.
- **D14. Abuse controls:** a loose IP layer, strict per-room and per-socket limits, Turnstile and the kill switch off by default. A **hard limit of 16 players per room**.
- **D15. Capacity stance:** built for Light and Normal use, degrading cleanly under Heavy, with no payment method on any account.

## Verification
- **M0:** resolve every [V] item:
  - whether auto-response replies are billed;
  - whether the rate-limit binding is available on Free;
  - whether static assets count toward the 100k/day;
  - whether a Vercel Hobby pause covers the whole team;
  - free Actions minutes for public repos;
  - the output-gate wording;
  - the Lucide icon names.
- **Each milestone:** the §12 phase-gate tests are the definition of done, followed by commit, push, PR, merge and tag.
- **M10:** measured dashboard usage must be within 2× of §9.3, and the Cloudflare static fallback must be deployed and working.
- **Documents:** `docs/PROJECT.md` and `docs/INTERVIEW_GUIDE.md` are updated at the end of every milestone, before the merge. The Mermaid diagrams should render in the Markdown preview or at mermaid.live.

**Sources (fetched 2026-12-16):**
- [DO pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/)
- [DO limits](https://developers.cloudflare.com/durable-objects/platform/limits/)
- [DO WebSockets](https://developers.cloudflare.com/durable-objects/best-practices/websockets/)
- [DO State API](https://developers.cloudflare.com/durable-objects/api/state/)
- [DO Alarms](https://developers.cloudflare.com/durable-objects/api/alarms/)
- [Workers limits](https://developers.cloudflare.com/workers/platform/limits/)
- [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)
- [Static assets billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)
- [Rate Limiting binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)
- [Observability pricing](https://developers.cloudflare.com/observability/pricing/)
- [Vercel Hobby](https://vercel.com/docs/plans/hobby)
- [Vercel fair use](https://vercel.com/docs/limits/fair-use-guidelines)
- [Vercel spend management](https://vercel.com/docs/pricing/spend-management)
