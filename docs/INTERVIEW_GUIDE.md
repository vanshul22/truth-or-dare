# Truth or Dare — Interview & Q&A Guide

> Use this when someone asks about the project: an interview, a code review, a demo, a friend.
> Master reference: [PROJECT.md](PROJECT.md).
>
> **Honesty rule:** answer in the past tense only for what is actually built. Until a milestone is merged, say "the design is…" or "I planned…". Fill in the **[RESULT]** markers with real numbers as milestones complete.
>
> **Status when this guide was written (2026-12-16):** architecture approved, no code yet.

---

## 1. Pitches

**30 seconds.** "Truth or Dare is a free, real-time multiplayer party game that runs in the browser. You enter a nickname, share a room code, and a server-controlled bottle, pen or wheel picks the same player on every device. It runs entirely on free tiers: a static Next.js site on Vercel and a Cloudflare Durable Object per room as the game server. There's no database and no Redis, and the server decides every outcome."

**2 minutes.** Add: "The interesting part is making real-time multiplayer work on free hosting. Vercel can't hold long-lived WebSockets on the free plan, so each room is a Cloudflare Durable Object: a single-threaded actor with its own SQLite storage. That removes race conditions inside a room and replaces what Redis would normally do. The server picks the target and the final spin angle, persists it, then broadcasts a snapshot, so every device animates to the same result. Rooms survive server eviction, reconnects are idempotent, and the 18+ content is enforced on the server."

## 2. Whiteboard walkthrough (draw in this order)
1. **Browser** (static Next.js from Vercel's CDN) → **Worker** `/v1` (create/lookup/upgrade) → **Room Durable Object** (one per room).
2. Inside the DO: **memory state** ⇄ **SQLite** (write-through), **hibernatable WebSockets**, one **alarm**.
3. One spin: `turn.spin` → check phase/permission → server RNG picks target + `finalAngle`, sets `startAt`/`revealAt` → write SQLite → broadcast snapshot v42 → every client animates to the same angle.
4. Failure paths: socket drops → reconnect with token → full snapshot; DO evicted → constructor reloads from SQLite; quota exhausted → `SERVICE_DEGRADED`, state unchanged.

## 3. Key numbers (cheat sheet)
| Fact | Value | Source |
|---|---|---|
| Cloudflare free: DO requests | 100k/day (incoming WS messages count 20:1; outgoing free) | Official docs [C] |
| Cloudflare free: SQLite | 5M rows read, 100k rows written per day, 5 GB | Official docs [C] |
| Cloudflare free: DO duration | 13,000 GB-s/day; idle hibernating objects aren't billed | Official docs [C] |
| Vercel Hobby | 100 GB transfer, 1M CDN requests, 1M function invocations/month; 30-day block if exceeded | Official docs [C] |
| This project on Vercel | static export: 0 functions; budget ≤25% of the shared pool | Design |
| Players per room | 2–16 (default max 8) | Design |
| Room expiry | 30 min idle, 10 min with no sockets, 15 min after the game ends, 12 h hard limit | Design |
| Prompt library | 1,340 prompts (1,070 for everyone, 270 for 18+ rooms), each in English and Hinglish; 480 at launch | Design |
| Themes | 6 (Neon, Minimal, Retro, Playful, Classic, Bubble) × light/dark | Design |
| Heavy-use estimate | 300 rooms × 8 players × 2 h/day → over the SQLite write and duration limits | Estimate [E] |
| Room DO tests (M2) | 333 tests total; 58 run inside the Workers runtime (eviction, write failure, expiry, abuse) | Measured |
| Engine tests (M1) | 255 total; engine coverage 98.5% statements, 95.7% branches (gate: 90%/85%); simulation = 50 games × 300 random inputs | Measured |
| Entry-flow checks (M5) | 563 unit tests; 27 real-browser checks; axe clean over 132 page states; Lighthouse A11y, Best Practices, SEO 100 and performance 86 on landing (gate was 90) | Measured |
| Lobby and mobile checks (M6) | 645 unit tests; 43 lobby and 27 entry real-browser checks; 294 mobile visits (6 sizes) with no problems; axe 144 room-screen checks clean | Measured |
| Spinner checks (M7) | 33 real-browser checks; 13 spin-math tests; 348 mobile visits including a 16-seat table | Measured |
| Turn-loop checks (M8) | 25 real-browser checks, 11 rule tests, axe 204 room-screen checks, mobile audit with prompt and paused states | Measured |
| Measured results | **[RESULT: fill in at M10 from the dashboards]** | — |

## 4. Questions and answers

### A. Product and scope
**1. What is it and who is it for?** A guest-first multiplayer Truth or Dare game for friends, couples and groups, played together on one screen (Local Group mode) or remotely on separate devices. No accounts; a nickname is enough.

**2. What did you deliberately leave out?** Registration, user-generated questions, AI, public rooms, voice/video and leaderboards (all excluded by the BRD) to keep it free, private and lightweight. Chat comes in Phase 2.

**3. How do you handle adult content?** A room is created as an "18+ room" or not, and that flag can't change afterwards. The server only serves adult prompts to 18+ rooms, every joiner must attest, and adult text is never in static files. It's a self-declaration and the UI says so; real age verification would need accounts or paid services.

**4. What changed from the original requirements?** Five change-log items (BRD-A1 to A5), all approved by the owner (e.g. a sixth Bubble theme and the 18+ room toggle). The change log is in PROJECT.md. I never silently changed requirements.

### B. Real-time architecture
**5. Why not run WebSockets on Vercel?** Vercel's WebSocket support is a beta that closes connections at the function's maximum duration (300 s on Hobby), and broadcasting across function instances needs a pub/sub layer like Redis. I'd rather use a model that fits the problem.

**6. Why Durable Objects?** One object per room gives a single-threaded actor with strongly consistent in-memory state, built-in SQLite, hibernating WebSockets and alarms. That is exactly the "room" abstraction, and it's free within quota.

**7. Why not Socket.IO / PartyKit / Ably / Supabase Realtime?** Socket.IO needs a persistent Node server (free hosts sleep). Managed services add quotas and put authority somewhere else. Supabase pauses idle projects. Raw WebSockets on Durable Objects need no client library.

**8. How do all players see the same result?** The client never decides. The server picks the target and computes the final angle and the start time, writes them, then broadcasts. Every client animates to that same angle at that same time (corrected by a measured clock offset); late joiners fast-forward to the end.

**9. How do you sync clocks?** Three `time.ping` samples at connect; offset = serverTime − midpoint of send and receive; use the median. It only schedules animations; correctness never depends on it.

**10. Why send full snapshots instead of deltas?** The state is small (under 8 KB), outgoing messages are free, and snapshots are idempotent: clients ignore any version that isn't newer. That removes gap detection, replay and patch bugs.

**11. What stops two people acting at once?** The Durable Object processes events one at a time, plus phase guards and `turnId` checks (`STALE_TURN`). There are no locks to write.

**How does the computer player work, and where does AI come in?** It is a third kind of seat. Two pure functions look at the room and decide its next move and what it says; the Durable Object only adds a short, human-looking delay with a timer. Its moves are ordinary commands, so the same rules apply to it as to people. It has no token, so no connection can pose as it; it only plays while a person is connected; it waits while someone is typing it a question; and it says it is a bot when asked. The moves are never decided by AI. An AI model (Cloudflare Workers AI) only words typed answers, chat replies and some praise, because written lines often miss the question. It is optional: a switch turns it off, and a slow, failed, blocked or over-quota call falls back to a written line, so the game never depends on it. Each call has a 4-second limit, each room a call limit, and a failure pauses calls for 10 minutes. The trade-off is that chat and answers may be sent to the AI service (the privacy page says so), though room codes are not and nicknames are swapped out first (best effort: a misspelt name gets through).

**How does "is typing a question" work without storing anything?** It is a separate frame, not part of the room state: the server checks the sender could ask right now and relays it to the others. A missed "stopped" message fixes itself, because clients drop the notice when the card changes or the writer goes offline. State that can be lost safely should not cost a database write or a snapshot version. The one exception came later: typing also holds the card (at most 45 seconds, once a turn), and that does go through the engine and into room state, because a rule that blocks buttons must be decided by the server and agree on every device.

### C. Persistence and recovery
**12. Why not rely on in-memory state?** A DO can be evicted, restarted or redeployed, and in-memory state resets. So every accepted command is written to SQLite before it is broadcast.

**13. Explain write-through.** Validate → apply to a copy → one SQL write (usually one row) → swap into memory → broadcast. Output gates hold messages until the write is confirmed, so clients never see unpersisted state.

**14. How does recovery work?** On the next event the constructor runs under `blockConcurrencyWhile`, migrates the schema, loads the room and players, and rebuilds presence from the sockets' attachments. A spin in progress survives because `startAt` and `revealAt` are absolute timestamps.

**15. Why one JSON "hot row" instead of normalized tables?** Row writes are the tightest free quota (100k/day). One row per turn step costs 1 write instead of 3–4, and the state is small enough to load whole.

**16. How do rooms expire and clean up?** One alarm per object, re-armed only by its own handler (each `setAlarm` costs a row write). On expiry it broadcasts `room.closed`, closes sockets, deletes the alarm and calls `deleteAll`.

**17. What if a storage write fails?** The command is rejected with `SERVICE_DEGRADED` and the state is unchanged, so memory and storage can't diverge. The UI says "Server limit reached" and when it resets.

### D. Consistency and reliability
**18. How do you prevent duplicate commands?** Each command carries a client `cmdId`. The last 64 results are stored in the same row write as the state, so a retry after a reconnect or even an eviction returns the original acknowledgement instead of running twice.

**19. How does reconnect work?** Capped exponential backoff with jitter, also triggered by `online` and `visibilitychange`. The client resumes with its player ID, token and epoch, gets a full snapshot, and re-sends unacknowledged commands with the same `cmdId`.

**20. What happens when the host disconnects?** After a 30 s grace period, the earliest-joined online device player is promoted. If nobody is eligible, the room pauses. A returning old host rejoins as a normal player. In Local mode, a host disconnect pauses the room.

**21. What if the selected player is offline?** The host can mark them absent, or it happens automatically after 60 s. "Absent" is recorded separately from "pass".

**22. How do you avoid room-code collisions?** Codes are 6 characters from a 28-symbol alphabet. Creating a room calls `init()` on the DO named by the code; the call is serialized per code, so a taken code is simply retried with a new one. A per-room `epoch` invalidates stale links and tokens if a code is ever reused.

### E. Security and privacy
**23. How do guest identities work without accounts?** The server issues a random 128-bit token and stores only its SHA-256 hash. The browser keeps the token per room. It's sent only inside the WebSocket handshake message, never in a URL, expires with the room, and is revoked on kick or leave.

**24. How do you stop one browser acting as two players?** Three layers, best-effort: a Web Locks + BroadcastChannel tab guard (one active tab per room, with a "Use here" takeover), a per-browser device ID that the server hashes and uses to refuse a second seat in the same room, and one socket per player. A private window or another browser can bypass it; stopping that would need accounts, which the product excludes. I documented that limit.

**25. How do you stop abuse?** The Worker's rate limit is best-effort and loose (Indian mobile networks share IP addresses). The strict, exact limits are inside the room: a token bucket per socket, caps on joins, sockets and message size, Zod validation of every frame. A kill switch and Turnstile are available but off by default.

**26. What stops a client from cheating?** The browser sends intents only. The server owns the randomness, prompt selection, turn order, timers and permissions, so a modified client can't choose its target or see other prompts.

**27. What privacy decisions did you make?** No accounts, cookies or personal data; no IP addresses stored; nicknames are temporary; room pages are `noindex`; avatars are a color and an initial.

### F. Free-tier engineering
**28. How do you keep it at ₹0?** Static Next.js on Vercel (no functions), game server on Cloudflare's free plan, no database or Redis, public GitHub repo for free CI, and no payment method on the Cloudflare account, so exceeding a limit causes errors, never a bill.

**29. Your other projects use free tiers too. How did you handle that?** Quotas are per account, not per project. Vercel Hobby is shared, so this project is a static export (0 function invocations, CPU or image transformations) with a ≤25% budget of the pool, a monthly manual check (Hobby has no alerts), and a rehearsed fallback that serves the same build from Cloudflare. It deliberately uses none of the Supabase, Neon or Upstash quotas.

**30. How did you size capacity?** Per-player-hour and per-room-hour unit costs (DO requests, rows written, duration) from the official limits, multiplied into Light, Normal and Heavy scenarios. Light and Normal use under about 16% of every quota; Heavy exceeds the SQLite and duration limits. I label estimates as estimates and verify against the dashboards at M10 **[RESULT]**.

**31. What happens when you exceed a limit?** Cloudflare operations fail until the 05:30 IST reset and the app degrades with a clear message. On Vercel Hobby, the feature is blocked for 30 days, which is why the fallback exists.

**32. Which facts did you verify and which did you assume?** Confirmed from official pages: limits, 20:1 message accounting, hibernation billing, alarm behavior. Marked "to verify" and resolved in M0: whether auto-response heartbeats are billed, rate-limit availability on the free plan, and whether a Vercel pause covers the whole team.

### G. Frontend and design
**33. Why a static export?** It keeps the Vercel footprint minimal (no server code to bill), is portable to Cloudflare, and the SEO pages are prerendered. The room link is `/room?code=…` because dynamic routes need a server in a static export.

**34. How do the six themes work?** CSS-variable token sets (6 presets × light/dark = 12) driving shadcn components. Appearance uses next-themes without a flash. Theme and motion changes never touch game state, so you can switch mid-game.

**35. How did you handle the Bubble theme's performance?** Transform-only animation, at most three `backdrop-filter` surfaces (the costly part on low-end Android), pre-blended translucent colors elsewhere, and bubbles paused when the tab is hidden or motion is reduced.

**36. How are the animations done?** Inline SVG spinners animated with transforms, using Motion in a lazy-loaded form. No Canvas or Three.js. The server sets the timing and final angle; the theme only changes decoration, never geometry.

**37. Accessibility?** WCAG 2.2 AA target: keyboard flows, `aria-live` announcements for turns, 44 px touch targets, contrast checked automatically for all 12 token sets, Truth/Dare always as icon + label + color, and a reduced-motion mode that keeps the same result and timing.

**38. How do icons and illustrations work?** Lucide icons (tree-shaken) plus two custom tool icons, and original inline-SVG illustrations whose colors are CSS variables, so each illustration adapts to every theme with no extra assets.

### H. Testing and process
**39. How is it tested?** Unit tests on a pure engine (seeded RNG, fake clock), Durable Object integration tests (including evict-and-reload and duplicate commands), content validation, multi-browser Playwright tests (synchronized results, reconnects, tab guard), axe accessibility checks, Lighthouse and bundle budgets, plus a manual phone checklist.

**40. How do you ship?** A public repo with a branch per milestone, a commit and push at every step (typecheck, lint and unit tests run on every commit), and a full test gate before merging, tagging and deploying. A red test blocks `main`.

**41. How do you keep prompt quality high?** Curated only, with a CI check for schema, length, banned terms, near-duplicates (trigram similarity ≥0.75 fails) and balance, plus editorial guidelines (consent, no coercion, nothing dangerous or illegal). I launch with 480 prompts instead of padding to 1,200.

### I. Trade-offs and reflection
**42. What are the biggest risks?** A free-tier change (mitigated by a pure, portable engine), the shared Vercel quota, the SQLite write budget at high load, and the limits of guest identity.

**43. What would you change at 10× scale?** Move off free tiers, add per-region room placement, put hot counters in a separate store, use Cloudflare queues for analytics, add real accounts for identity, and re-evaluate persistence of history.

**44. Why a pure reducer for the game engine?** It is deterministic with an injected clock and RNG, so every rule is unit-testable without Cloudflare, and the same engine could run on a Node server if the host changes.

**45. What did you learn / what would you do differently?** **[RESULT: fill in per milestone. See the stories below.]**

---

### J. Real lessons from building (added as milestones complete)
**46. (M0) Did anything in your plan turn out wrong?** Three toolchain details. The latest TypeScript (7) wasn't supported by `typescript-eslint`, so I pinned TypeScript 6. The Cloudflare Vitest package I'd planned (`vitest-pool-workers`) was deprecated and renamed to `@cloudflare/vitest-plugin`, which I found by reading the installed package instead of trusting memory. And Vitest 5 didn't match the plugin's supported range at the time I first installed it, so I moved to Vitest 4. None of it changed the architecture, which is why the architecture was kept separate from tool versions.

**47. (M0) How do you stop a misconfigured deploy from silently pointing at localhost?** The public config module has localhost defaults only outside production builds. A production build with any variable missing fails with a clear message, and a unit test and a manual build check both prove it.

**48. (M0) How do you keep your email out of a public repo?** Commits use the GitHub no-reply address for this repository only.

**49. (M0) You deploy straight to production with no staging. Isn't that reckless?** It was a deliberate product decision: one environment means no config drift, fewer variables, and no duplicate quota use on free tiers. The risk is no soak time, so I covered it differently: a pre-commit hook and CI run the full test suite (including tests inside the real Workers runtime) before anything can merge; dev-only routes are gated in code and always off when deployed, and a check proves the deployed route returns 404; and both platforms support instant rollback (`wrangler rollback`, Vercel promote-previous). Local development and tests override settings with gitignored or test-only files, which are not environments. If the user base grew, the first thing I would add back is a staging Worker, which is cheap because the config is already one file.

**50. (M0) Tell me about a deploy you got wrong.** To stop Vercel building previews I set an "ignored build step" that skipped any build where `$VERCEL_ENV` was not `production`. That variable is not set when the ignore command runs, so it skipped the production build as well. The old site stayed up because Vercel only promotes a build that succeeds, I caught it by running a live check that looked for the new build's content instead of trusting the green CI, fixed the rule to use `$VERCEL_GIT_COMMIT_REF` (which is available), and redeployed. Lesson: verify the deployed artifact, not just the pipeline status.

**51. (M0) A health-check page showed a red failure in production. Was it a bug?** No, it was a UX bug. The check exercised a dev-only WebSocket route that is intentionally disabled in production, so it correctly failed, but a red X taught the wrong lesson. I added a third state, "skipped", detected by a plain HTTP probe (404 means the route is off, 426 means it is on), and a unit test for it.

**52. (M1) Why ban string literals, and why not use TypeScript enums?** String-literal unions catch typos only where the type is declared, but a bare `"NOT_HOST"` in a comparison or test is easy to mistype, impossible to rename safely and hard to search for. Every identifier is now declared once in an `as const` object and read as `ERROR_CODE.NOT_HOST`. I chose plain objects over TypeScript `enum` because they erase to ordinary JSON-safe values (the wire format is unchanged), work directly with Zod 4 (`z.enum(OBJECT)`) and derive their types with one helper (`ValueOf`). An ESLint rule makes the convention a build failure rather than a habit: it forbids literals on either side of `===`/`!==` and in `case` labels. Human-facing copy deliberately stays inline.

**53. (M1) How do you test a game engine with this many rules?** Three layers. Hundreds of small example tests state each rule (who may spin, what the skip limit does, who becomes host). Because the engine is a pure function with the clock, the randomness and the prompt source passed in, every test is deterministic and needs no mocking. On top sits a randomised simulation: seeded random games with legal and illegal inputs, where after every accepted input about twenty invariants must hold (one host who is a real player, no orphaned shared-screen seats, a turn in each phase has what it needs, stats add up, limits are never exceeded, no adult prompt in a normal room). A failure prints the seed, so it replays exactly.

**54. (M1) Did the simulation find anything the example tests missed?** Yes, on its first run. A command could be sent "as" a shared-screen seat, which has no connection and cannot send anything in reality, and `seat.add` from such an actor created a seat controlled by another seat, breaking the "controller is a device" invariant. The Worker would never route a message that way, but the engine should not rely on its caller being correct, so the reducer now rejects non-device actors, with a regression test. Lesson: state the invariants first, and let a fuzzer attack them.

**55. (M1) How do you stop the server leaking private state to clients?** The snapshot is built as an allow-list: a function copies named fields into a new object, so a field added to the room state later is not sent until someone adds it on purpose. Tests serialise the snapshot and assert it contains no device hash, no idempotency ring and no prompt pool, and the simulation repeats that check after every step. The opposite approach (strip secrets from a copy of the state) fails open when someone adds a field.

**56. (M1) What does 90% coverage prove?** Less than people think, which is why it is a floor and not the goal. It proves no engine branch is entirely unexercised and catches dead code. Whether the assertions are meaningful comes from the invariant checks and the rule-by-rule tests. The gate is in CI so it cannot quietly slip, and it covers only the pure game logic, where it is cheap to reach.

**57. (M2) How can a Durable Object never disagree with its own database?** The write comes first. An input is run through the pure engine on a copy, the copy is written to SQLite in one transaction, and only if that succeeds does it replace the in-memory state and get broadcast. If the write throws, the command is rejected with a "degraded" error and nothing else changes. A test makes the store throw, checks that clients see no new snapshot, then evicts the object and confirms the reloaded state is the old one.

**58. (M2) Two messages arrive at once. What stops them corrupting a room?** Each handler does its asynchronous work (hashing the token) first, then runs one synchronous block: read state, reduce, save, swap, broadcast. Durable Objects run JavaScript on one thread and only interleave at an `await`, so nothing else can run inside that block. The rule is "no await between reading the state and committing it".

**59. (M2) What happens when the object is evicted mid-game?** The hibernatable sockets stay connected, the in-memory state is gone, and the next message wakes a fresh instance whose constructor reloads the room from SQLite and fixes each player's online flag against the sockets that really exist. Absolute timestamps (spin start and reveal) mean a spin in progress is unaffected, and the idempotency ring is persisted so a client retry is still applied once. Tests evict with sockets hibernated and with sockets closed.

**60. (M2) How do you store secrets for people who have no accounts?** A random 128-bit token is shown to the browser once. The server stores only a SHA-256 hash salted with the room's epoch, compares in constant time, and deletes it when the player is kicked or leaves. A leaked database cannot be replayed, and a token from an old room never works in a reused room code.

**61. (M2) What surprised you about Durable Object SQLite?** `PRAGMA user_version`, the usual way to version a schema, is not permitted (`SQLITE_AUTH`), and I only found out by running the real runtime in a test. The version now lives in a one-row table. Lesson: test against the production runtime early, not a mock.

**62. (M0/M2) How did you verify that heartbeats are free instead of trusting the docs?** I deployed a throwaway Worker with the same hibernation auto-response, sent one WebSocket and 2,000 pings, and read the Durable Object Requests metric for that window. Billing at 20:1 would have shown about 100 and at 1:1 about 2,000; it showed about 8 (the upgrade plus a few real messages). The measurement turned a documented-but-uncertain claim into a measured one, and I deleted the throwaway Worker afterwards.

**63. (M3a) How do you stop bad content reaching production when anyone can edit a JSON file?** The same way code is protected: a gate in the pre-commit hook and CI. Every file is parsed with a strict schema, then a linter checks what a schema cannot: 18+ wording must sit in prompts marked adult, physical wording must be marked in-person, banned terms are never allowed, and no two prompts of the same type may be near-duplicates. A violation fails the build, so unsafe content cannot merge. Each rule has tests in both directions, one that must be flagged and one that must not.

**64. (M3a) How does the near-duplicate check work, and why that method?** Each prompt is lower-cased, stripped of punctuation and cut into overlapping three-character windows. Two prompts are compared by Jaccard similarity (shared windows divided by all windows); 0.75 or more fails. It catches reworded copies ("What's the most embarrassing song in your playlist?") that an exact match misses, needs no model or service, and runs in milliseconds for 500 prompts. The limit is that it sees spelling, not meaning, so two prompts that ask the same thing in different words still need a reviewer.

**65. (M3a) How do you know the library will never leave a game with nothing to ask?** A coverage check asks the real selector, for every deck a room may use, every single difficulty, truth and dare, every room mode and the smallest group, whether any prompt comes back. Mixed rooms only receive prompts valid for both in-person and remote play, so each cell needs enough of those. Any empty cell fails the launch gate. It is the content-side twin of the engine's invariant tests: define what "never stuck" means, then check it mechanically.

**66. (M3a) Why did a plain word-list filter produce false alarms, and what did you change?** Substring matching flags innocent words: "bra" inside "brave", "strip" inside "stripe". Matching whole words after normalising punctuation removes that class of error, and an explicit `*` marks the few terms that should match any ending (`kiss*`). The lesson is general: a filter's false positives teach people to ignore it, so tune it until a failure always means something.

**67. (M3b) How do you keep adult content out of the browser entirely?** The library is imported only by the Worker, and a CI step scans the built static site for every one of the 480 prompt texts and fails if any is found. The client only ever receives the single prompt being played, inside a snapshot the server builds. A rule that "adult text never reaches static assets" is easy to break by accident with one wrong import, so it is enforced mechanically instead of by review.

**68. (M3b) How did you write 480 prompts without a pile of near-copies?** Each deck had a quota per difficulty and type, and the build had automatic gates: schema, placement of 18+ wording, banned terms, and near-duplicate detection across the whole library, not per deck. It still found three pairs I would not have noticed (for example two decks both asking what you would "change about yourself" in slightly different words). The gates made writing faster, because a failure named the two ids and the similarity, and I changed the wording instead of arguing with it.

**69. (M4) How do you make six themes in light and dark without a mess of overrides?** One typed table holds each theme's colours, radius, shadow, fonts and icon weight. A generator turns it into CSS variables, so every component only says `bg-surface` or `text-truth` and never knows which theme is active. Anything a table cannot express (the Retro hard shadows, the Bubble floating bubbles) is a few hand-written rules keyed on one attribute. A test fails if the generated file drifts from the table, so the CSS and the table cannot disagree.

**70. (M4) How do you prove the themes are readable?** The contrast ratio is computed in code (the WCAG formula) and tested for all 12 theme and mode combinations: text on the page and on cards, labels on every filled button, and accent colours as icons. The label colour on a filled button is not hand-picked: the code chooses black or white, whichever reads better. The test caught a real problem: one of the plan's colours was under the threshold on its light background and had to be darkened.

**71. (M4) How do you avoid the flash of the wrong theme on load?** A tiny script in the head reads the saved preferences and sets the theme attributes before the first paint. It is generated from the same constants as the app, validates every value, and falls back to defaults on any problem. It is an external file rather than inline so a strict Content-Security-Policy does not need an exception.

**72. (M4) How do preferences stay in sync across tabs?** Each change is validated, saved to localStorage and posted on a BroadcastChannel; other tabs validate the message and update without saving again, so there is no echo loop. Every storage and channel call is wrapped, so a private window or an old browser still works with in-memory preferences. The store is plain TypeScript with its storage and channel injected, so all of this is tested in Node with two fake tabs.

**73. (M4) Did you hit a performance surprise?** Yes, twice. The plan said the landing page should ship under 90 KB of JavaScript; measuring the untouched skeleton showed 180 KB, nearly all framework, so the budget was never reachable and is now re-baselined. And importing Zod for six trivial checks added about 30 KB on every page, so the preferences use small hand-written checks. Lesson: measure the baseline before setting a budget, and watch what a convenience library costs on the first page.

**74. (M5) Why does the browser never import Zod when the server uses it?** Zod added about 30 KB gzipped to every page, and the landing page is the first thing a visitor sees. So the client has small hand-written checks and a Zod-free module for shared defaults and choices. The risk of writing a rule twice is covered by drift tests that run the real Zod schemas against the client's checks, so a change on one side fails a test instead of shipping a mismatch.

**75. (M5) The page shows values saved in the browser. How do you avoid a hydration mismatch?** The server cannot know the stored nickname or deck, so the first client render must match the server HTML. A small hook reports whether the code is running in the browser, and the form is remounted with a different key once it is, starting from the stored values. That avoids both the mismatch warning and setting state inside an effect, and the form shows blank for one frame instead of flickering between values.

**76. (M5) How do you stop a non-adult room from using the adult deck?** In two places, for different reasons. The wizard locks the deck and drops it when 18+ is switched off, which is for the user. The Worker refuses the request anyway (the room must be created with attestation, and the adult-only deck is rejected in an all-ages room), because anything in the browser can be bypassed. The end-to-end test sends the bad requests directly and checks for the 400 responses, so the server rule is proven without the UI.

**77. (M5) What stops one browser taking two seats in the same room?** The seat (player id, token, epoch) is stored per room code in the browser, and the join screen checks it first: a browser that already holds a seat is offered "Go to the room" instead of a second join. The server enforces the same rule with a hash of the device id (M2). The browser check is the friendly path and the server check is the real one. A private window can still bypass it, which is documented as a best-effort limit because the product has no accounts.

**78. (M5) The owner said five themes looked flat. What did you change?** The themes differed only by hue, so I changed what makes a theme recognisable: the atmosphere behind the page (glowing orbs, a perspective grid floor, pixel stars, confetti shapes), the card shape (gradient-lit border, hairline, pixel-notched steps, a hard outline shadow, a double rule with gold corners) and the title style. All of it is CSS using masks, pseudo-elements and shadows, never a background colour, so the colour tokens and the automatic contrast test stay in charge. Motion layers stop in Reduced and Off. I checked 24 screenshots by eye, and two title effects that smudged (stacked shadows) were simplified.

**79. (M5) What did the accessibility audit find that you would not have seen by eye?** Three real problems. The 18+ badge sat over a lightened part of a deck cover and was below 4.5:1; error text in the dare colour was too faint in light themes; and a card used a level-three heading directly under the page title. The fixes were an opaque badge, normal-coloured error text with a warning icon (so colour is not the only signal), and a correct heading level. The audit runs axe over every theme, mode and screen (132 states), so a theme change cannot quietly reintroduce them.

**80. (M5) Lighthouse performance came out at 86, not 90. What did you do?** I measured before guessing. Accessibility, best practices and SEO were all 100. The real largest paint was 1.5 s, but Lighthouse's simulated throttling gives about 3.3 s, and the cost was framework JavaScript on the main thread. I fixed what was fixable (font preload, loading the preferences panel only when opened, and serving the local build compressed with long cache headers, as production does) and moved the score from the mid 60s to 86. The rest is the framework baseline from M4, so the honest answer is to record the deviation and re-baseline the JavaScript budget at hardening, not to hack the score.

**81. (M5) A test showed 404 errors in the console that production does not have. How did you find out?** The static export writes its prefetch files at one path but Next asks for a slightly different one. Vercel maps it, my local test server did not, so every page logged missing files. I confirmed on the live site that the requested path returns 200, then taught the local server the same mapping. A Windows detail cost one more attempt: path normalising flips slashes, so the mapping has to run before it. Lesson: when a test environment differs from production, prove what production does before changing the app.

**82. (M6) How do you stop one browser from acting as two players?** Three layers, and I say plainly that it is best-effort. The server stores a hash of a random per-browser id and refuses a second seat from the same browser in the same room. In the browser, a Web Lock named after the room lets only one tab hold the connection; other tabs wait and show "Use here". And a newer connection for the same player closes the older one. A private window or another browser bypasses all of it, and real identity would need accounts, which this product deliberately does not have.

**83. (M6) Why a lock queue instead of tabs messaging each other?** A message-based election needs timeouts and has to guess when an owner has died. The browser releases a Web Lock the moment its tab closes or crashes, and a queued request is granted automatically. So a waiting tab is promoted with no heartbeat at all, and "Use here" is one request with the steal option. I kept a BroadcastChannel election only as a fallback for browsers without Web Locks, and the fallback had a real bug that tests caught: the tab that was stopping answered its own "who is active?" probe, so I clear its message handler before announcing that it has left.

**84. (M6) How does the client survive a dropped connection mid-command?** Every command carries an id. If the socket drops before the acknowledgement, the client reconnects with backoff and jitter, resumes with its stored seat and re-sends the pending command with the same id, so the server applies it once. Commands older than 30 seconds are dropped rather than replayed late. After it has been welcomed once, the client never gives up; it shows a banner and keeps trying. A bug I found with a test: the backoff stayed at 8 seconds forever because I looked up the next step past the end of the list instead of using the cap.

**85. (M6) How did you make sure the whole site works on a phone?** I turned it into a test. A script builds about 30 real screens (it creates real rooms and joins them), visits each at six sizes including 320 px wide and landscape, and fails on horizontal overflow, tap targets under 44 px, form fields under 16 px (which makes iOS zoom), tiny text and a viewport that blocks zoom. The first run found 31 problems, among them a header that overflowed at 320 px, switches 25 px tall, one-letter buttons 39 px wide and no safe-area handling for notches. Then I looked at the screenshots, which found something the numbers could not: the sticky Start button label wrapped onto two lines.

**86. (M6) Your accessibility check failed in light themes but the page looked fine. What was it?** The failures were false. I switched the theme by changing attributes on a page that was in a background tab, and Chrome does not advance CSS transitions there, so colours were half-switched when the checker measured them. A screenshot, which forces a frame, showed the mix of dark background and light cards. I turned transitions off in the audit and the failures vanished. The same run also found one real problem: a read-only, scrollable settings panel with nothing focusable in it, which keyboard users could not scroll. Lesson: check whether a failure is in the product or in the measurement before fixing anything.

**87. (M7) How do all players see the same spin, even with different themes and devices?** The server decides everything once: the target, the start time, the reveal time and the exact final angle. Each device then computes where the pointer is as a pure function of that plan and its estimate of the server clock. Nothing is animated from per-device state, so a different theme, tool or motion setting can change how it looks but never where it ends. I tested it with three real browsers on different themes and motion settings and compared the final angle and the picked player.

**88. (M7) What happens if someone reloads or opens the room in the middle of a spin?** Because the picture is computed from the time, they land on the right frame immediately: still spinning if it is early, already settled if it is late. There is no catch-up code. The test reloads one browser during a spin and checks that it ends on the same player and the same angle as the others.

**89. (M7) How does it respect people who dislike motion?** There are three levels. Full runs the whole spin. Reduced turns the pointer quickly to the final angle and waits. Off jumps straight there. The reveal still happens at the server's time in all three, so nobody learns the result earlier or later because of a setting.

**90. (M7) Wheel, bottle and pen look different. How do you keep one source of truth?** They are only drawings. The pointer angle is the same number for all three; the wheel simply turns the other way so the picked slice ends under a fixed pointer. Colours, outlines and glow come from CSS variables per theme, never geometry, so a theme cannot change the answer.

**91. (M7) Your layout checker passed, but a screenshot showed a problem. What was it?** With a full table of sixteen, notices appeared over the bottom action buttons. The numbers could not see it because it was a stacking order issue rather than overflow or size. Separately, my checks reported false problems for the wheel (SVG text measured in drawing units and a turning box whose corners stuck out), which I fixed in the check or the stage instead of switching the check off. Lesson: use screenshots and numbers together, and explain every failure before silencing it.

**92. (M8) Where do the rules for who can press what live?** In two places that must agree. The server enforces them on every command, so a hacked client gets nothing. The browser has one small pure function that decides which buttons to show, written to mirror the server's rules, with a unit test per rule. The picked player (or the device controlling their shared-screen seat) chooses, skips and passes; the host can also mark a turn done; Skip vanishes at the limit but Pass never does, so nobody can be trapped.

**93. (M8) What happens when a player's phone loses signal during their turn?** Everyone else sees that the player is offline and the host gets a "Skip them now" button; if the player does not return within a minute the server skips the turn by itself. If the player comes back in time, the app resumes with the same prompt on screen and they can finish it. I tested both paths with a deliberately cut connection.

**94. (M8) What happens if the host leaves in the middle of a game?** Leaving on purpose hands the room to the next player straight away, with no grace period. They immediately get the host controls, can spin, pause and resume, and the turn in progress carries on. A host who only loses signal gets a 30-second grace before the room moves on, so a short drop does not take away their role.

**95. (M8) Why were settings locked during a turn?** Changing the deck or the kinds of prompts after a prompt was drawn would make the current turn inconsistent, so the server only allows changes in the lobby, when paused, or between turns. The interface shows the fields disabled instead of letting people try, and a real-browser test checks both states.

**96. (M8b) How does the prompt timer stay in step on every phone?** The server stores an absolute end time with the prompt and sends it in the snapshot. Each device subtracts its own estimate of the server clock offset (the one the spinner already uses) and shows the seconds left, re-rendering once a second on the second boundary. Nothing counts down on the server: the end time is a deadline of the room's single alarm, so reloads, reconnects and late joiners all see the same number. The real-browser test checks three phones agree within a second.

**97. (M8b) What happens to the clock when the game is paused?** The reducer compares the room's status before and after every input. Playing to paused stores the time left; paused to playing sets a new end time. Because it watches the status instead of the pause command, every way a room can pause is covered by one piece of code: the host pressing Pause, the host leaving, the shared-screen host going offline, or too few players. A pause of ten minutes costs the player nothing.

**98. (M8b) Why does time running out not end the turn automatically?** It was the owner's decision: a timer that silently passes someone can feel unfair, and a party game is run by the people in the room. So at zero everyone is told, Skip disappears and the host chooses Done or Pass. That needed one engine change: the host may pass for the player, but only once time is up. Before that, Pass stays with the player.

**99. (M8b) Why does the server check the timer on commands as well as on the alarm?** Alarms can arrive a little late. If a player pressed Skip a moment after their time ended but before the alarm ran, a clock that only the alarm moves would let it through. The engine settles any expired timer at the start of every input, the same trick used for the spin reveal, so the rule is the same whichever event arrives first.

**100. (M8c) How do you show pictures without making every update heavy?** The snapshot that goes to every player on every change carries only a small number for the avatar and a version number for the photo. The photo itself is a 96 px JPEG, stored in the room's own SQLite table and fetched once per device from a URL that contains the version, so the browser caches it for a year and a new photo simply means a new URL.

**101. (M8c) Why shrink the photo in the browser?** The server then never receives, stores or sends a full-size picture, so a phone camera photo of several megabytes becomes about 3 KB before it leaves the device. The server still checks the size, the image type (by its first bytes, so a renamed script or an SVG is refused) and who may upload, because the browser cannot be trusted.

**102. (M8c) What are the risks of letting people upload photos, and what did you do about them?** A photo can be inappropriate and there is no free automatic moderation. The answers are: the feature is off by default and the host switches it on, the host can remove any photo, turning the setting off deletes every photo, photos are deleted with the room, they are tiny and cached privately, and the setting itself warns the host to allow them only with people they trust. For a public launch in India the intermediary rules for user content would need legal advice.

**103. (M8c) How did you add columns to a live database?** Schema versions are kept in a one-row table. Version 2 adds two columns with defaults and a new table, so older rooms upgrade when they load and a mixed fleet never reads a column that is not there. An older Worker refuses a newer database instead of corrupting it.

**104. (M8c) Why is the "Kasam" oath not enforced by the server?** It is a social ritual, not a game rule: the server cannot know whether someone is honest. Making the game wait for every device to swear would add a new turn state and a rule for players who are offline, for no safety gain, so it is a dialog on each device that closes with one tap and appears only at the first turn.

**105. (M8d) Why is the skip allowance counted from the player's stats rather than a per-turn counter?** The rule is "per player, per game", and the engine already keeps per-player, per-game stats that reset when a game starts. Reading the allowance from the same number that results will show means there is one source of truth and no second counter that could drift. The per-turn counter was removed.

**106. (M8d) How does the server make "end game" exit everyone?** The reducer only changes state; the Durable Object adapter looks at the result. If the status became ended, it handles it like expiry: delete storage, close every socket with a dedicated close code (4010), and the client maps that code to a clear "The host ended the game" screen. A dedicated code, not the generic "room closed", lets the screen say who ended it and forget the saved seat.

**107. (M8d) How do you hide 18+ options without making it a security feature?** The create page reads one private query parameter and shows the audience step and adult decks only then. It is a discoverability choice, so nobody who does not want 18+ is shown it. The real rules (immutable `isAdult`, attestation, deck lock, adult text only in the Worker) are enforced on the server and unchanged, so knowing the parameter grants nothing the toggle did not already.

**108. (M8d) How do you make a game screen that fits any device without scrolling?** The screen is a four-row grid exactly as tall as the viewport (`dvh`, so mobile browser bars are counted). The one flexible row holds the board, which uses container-query units to become the largest square that fits; the turn zone has a fixed height and centres whatever phase it is showing. Because the zones never resize, the layout cannot jump between phases. On wide screens the grid becomes two columns. The audit enforces it by measuring `scrollHeight` and each zone's overflow at six sizes and six themes.

**109. (M8e) Why is chat not stored in the database?** Chat is relayed by the room's Durable Object and kept only in its memory (the last 50 messages, so a late joiner sees recent context). Storing it would spend SQLite rows, the tightest free-tier limit, for something the product does not need: the BRD excludes permanent chat history, and a friends-only party game is better when messages vanish with the room. The cost is that history can disappear when the object is evicted; game state is unaffected because it lives in SQLite.

**110. (M8e) How does the sender know a chat message was delivered, and why not queue it like a game command?** The sender tags each message with a `ref`. The server broadcasts to everybody, including the sender, with that `ref` attached; the sender's screen shows the message as sent only when the echo arrives (6 s timeout, then "not sent"). Game commands are queued and re-sent after a reconnect because losing a turn is bad; a chat message re-sent minutes later would appear out of context, so chat frames are never queued.

**111. (M8e) How do you moderate chat in a game with no accounts?** In layers: shared text clean-up (normalise, strip invisible characters, reject links), a server-side blocklist check (self-harm, minors, privacy; adult words are allowed because 18+ room members opted in), per-player rate limits, a host switch to turn chat off, and a per-player mute. There is no human moderation, which is why it is documented as best-effort and why the legal ceiling for content is a launch question for the owner.

**112. (M8e) How did the reactions stay light and accessible?** A reaction is a tiny frame with one of eight emoji, rate limited and never stored. The client shows it as a CSS animation (transform and opacity only), fades in place under Reduced motion, shows nothing under motion Off, and announces "Riya reacted 🔥" to screen readers. A baseline sequence number stops old reactions replaying after a reconnect.

**113. (M8e) What did the mobile audit catch on the chat work?** Two things a human would likely miss: the Send button was pushed 14 px off a 360 px screen because a CSS grid column was as wide as the input's intrinsic width (fix: `minmax(0, 1fr)`), and a long dare plus the timer overflowed the fixed turn zone on a 320 x 568 phone only when the random prompt was long (fix: a taller zone and a smaller font for long prompts). The lesson is that random content needs worst-case layout tests.

**114. (M8f) Why does a game have a fixed length, and where is the count kept?** A party game that never ends has no result to share and no moment to stop. The host chooses 5 to 50 turns in the lobby; the setting is locked after the start so everyone knows the length. The engine already numbered turns (`turnCounter`), so reaching the limit is one comparison in `resolveTurn`, and the snapshot reports "played of total". No new column was needed, so no database migration.

**115. (M8f) How do you keep a result screen without paying to keep the room?** The room stays in the Durable Object for the existing 15-minute "ended" expiry, which deletes everything when it fires; the results are just the players' stats already in the snapshot. Only a host who presses End game closes the room at once, which is the one case where an immediate close is what people expect.

**116. (M8f) Why ration passes?** A pass is a refusal. With skips limited but passes unlimited, the cheapest way out of every prompt is to pass, so the allowance moved from "unlimited" to "N per player per game", counted from stats the engine already keeps. The one exception is the host passing for someone after the prompt timer ran out, because that is the host's decision and must never be blocked.

**117. (M8f) What is the lesson from the test kit changing?** Adding a limit to a default broke tests that play hundreds of turns, not because the rule was wrong but because the tests assumed no limit. The fix is in one place: the test kit lifts the limit unless a test asks for it, and the tests about the limit ask for it.

**118. (M8h) How did you check a guest-first game against India's DPDP Act?** By listing what is actually collected (nickname, an optional photo, a hashed seat key and browser ID, memory-only chat) and mapping each to the Act's duties: notice and consent (privacy page and a note at the photo button), minimisation and erasure (nothing outlives a room), children (the Act's under-18 rule cannot be met without verifying age, which a no-accounts game cannot do, so it is documented as an open risk with the stronger options), and a contact for grievances (the owner must supply one). It is an engineering review, not legal advice, and it says so.

**119. (M8h) Why does a chat preview use a CSS animation instead of a timer?** A timer means state, effects and clean-up, and React's lint rules rightly dislike setting state in effects. A keyframe animation keyed by the message id restarts for every message and ends with the element hidden. With animation switched off (motion Off) the element simply stays hidden, which is the right behaviour for that setting.

**122. (M8i) Why send both languages instead of asking the server for one?** The prompt is about 100 characters, so the second wording adds almost nothing to a message that was already being sent, and it means a player can flip languages instantly and offline-tolerantly. The server still never sends the pool, only the current prompt, and the language choice is a device preference that never reaches the server, so it cannot affect the game state or the free-tier budget.

**123. (M8i) How do you stop a second language from becoming a loophole in your content rules?** The lint treats the Hinglish line as a first-class prompt text: the same banned, adult-only and contact lists, the dare-is-not-a-question rule and a "must differ from the English" check all run on it, and the blocklist gained Hindi and Hinglish terms plus a Hindi-abuse category. Without that, a clean English line could carry a Hinglish line that the English word lists would never catch, so the safe-by-default rule would only hold in one language.

**124. (M8j) How do answer options work without breaking a no-scroll game screen?** They are not on the game screen at all: the picked player opens a bottom sheet. Options are capped at four short labels so they fit as a 2 x 2 grid on a 320 px phone, and the answer is a single idempotent command validated by the server. It costs no extra database write beyond ending the turn, because it travels on the turn's result.

**125. (M8j) Why is an answer not just a chat message?** It has different rules. Only one person may send it, only while their truth is showing, exactly once, and it ends the turn. Putting it on the turn's result gives all of that from the existing turn guards (phase, turn id, "can this device act for that seat") and from command idempotency, and a reconnecting player gets it with the snapshot. A chat message would have needed every one of those checks added back.

**126. (M8j) How do the client and server agree on what a valid answer is?** One pure function, `checkAnswer(spec, input)`, in the shared folder. The button stays disabled until it passes, and the server runs the same function again, because the client is never trusted. The content filter runs only on the server, so the refusal is returned as an error code and shown inside the sheet.

**127. (M8j) What did testing find that the assertions did not?** Screenshots on a 320 px phone showed the language pill split into two halves, because the game screen pads every button class and squeezed the visible part, and the Close button wrapping onto its own row. All checks were green at the time. The tests prove behaviour; a picture is still needed to prove it looks right.

**128. (M8j) Two players reported that everyone looked the same colour. What was wrong?** Each player got the next hue in a list of 16, 22 degrees apart, so the first four were all red to orange. The fix is an order that jumps around the wheel, so any small group is far apart, with no change to what is stored.

**129. (M8k) How do you rewrite 660 prompts without breaking the game?** The words change and the identity does not. Each prompt keeps its id and bumps `rev`, so the no-repeat memory and saved rooms still work. Drafts were plain text files, one line per prompt, merged by a script that fails on a missing or unknown id, and then the same schema, word lists, near-duplicate and launch gates that run in CI checked the result.

**130. (M8k) The content checker rejected good prompts. What did you change, and why not reword them?** `kiss*` matched "kissa", the everyday Hinglish word for a story, and `hug*` matched "huge". Rewording around a false alarm would have made the writing worse for good, so the two wildcards became lists of real word forms, with a test that keeps "kissa" and "huge" allowed. The other hits were reworded.

**131. (M8l) All the audits were green. How did you find that pop-ups hid the Spin button?** By playing a game on two phone-sized screens and looking at a picture of every step. The layout audit compares controls with controls, and a pop-up is not a control, so it could not see this.

**132. (M8l) Why did a 4 second pop-up stay on screen for a whole game?** Its timer effect listed the dismiss callback as a dependency, and the parent passed a new function on every render, so a busy room restarted the timer again and again. `useEffectEvent` reads the latest callback without making it a dependency. The first test I wrote passed on the broken build because it had long quiet gaps, so it was rewritten to keep the room busy until it failed, and then fixed.

**133. (M8m) You added 500 prompts at once. How did you keep the quality from slipping?** The same gates that guard one prompt guard five hundred: schema, blocked words, adult and physical wording only where allowed, and near-duplicate detection across the old and new text together. The first run caught decks that were one dare short, option labels in the wrong column and six wording hits. The gates cannot judge whether a question is fun, so the owner still reviews the wording.

**134. (M8m) Why raise the launch target when you add content?** The target is the floor CI enforces. Left at 60, a bad merge could drop half a deck and still pass. At 110 the new volume is protected the same way the launch volume was.

**135. (M8n) What did it take to add a whole new difficulty level?** One value in the enum, two label maps, the deck catalogue and the content. Settings validation, the prompt selector, the pickers and the launch gates all read the deck's level list, so they followed without edits. The gates also refuse a level that could not serve some room mode, so the content had to arrive in the same change.

**136. (M8n) Did the new level need a protocol version bump?** No. An old tab does not reject an unknown level, it only has no label for it until it reloads. A version bump would have thrown every open game out to fix a blank chip.

**137. (M8o) How do you play a party tune without shipping an audio file?** Web Audio: each note is an oscillator with a volume envelope, scheduled on the audio clock from a small table. It costs no download and there is no licence to track. The tests check its length, that it follows the volume setting and that overlapping notes never add up loud enough to distort.

**138. (M8o) Browsers block sound until the user interacts. What did you do?** The room page creates and resumes the audio context on the first tap. At the end of a game the code resumes it again, and plays only if it is really running. Scheduling into a suspended context would be worse than silence, because the tune would start later at the next tap.

**139. (M8o) What broke when you added a spinner called spoon?** One test: it used "spoon" as its example of an invalid value. A good example of an invalid value is one nobody will ever add.

**140. (M9a) Your rule said no Zod in the browser, yet it was in every page. How?** One import: the environment config validated two URLs with a Zod schema, and the root layout imports that file. Nothing failed, the bundle just grew by about 30 KB. The fix was two small hand-written checks, and the lasting part was a test that walks the imports from the app folder and fails if any path reaches zod.

**141. (M9a) How do you stop a performance rule from decaying?** Turn it into a test. A rule in a document is forgotten; a test that fails the build with the exact import chain is not. The guard was written first and seen to fail on the old code.

**142. (M9a) Why was the join page empty in the static HTML?** Reading the query string forces a client-only page, so the server sent nothing inside the Suspense boundary. Moving the heading outside the boundary put real text in the HTML, so something paints before the script runs.

**143. (M9a) Lighthouse gave 83, 87 and 96 for the same build. What do you report?** The median of three, and say that it varies by a few points. Simulated throttling on a busy laptop makes the main-thread numbers noisy, so one run proves little.

**144. (M9b) The owner wanted custom questions "not saved in a database". Where do they live?** On the room's own state, in that room's storage, which is deleted when the room closes. That is not a database in the owner's sense: no shared store, no log, nothing that outlives the room. It also means a server restart in the middle of a game does not empty the list. Memory-only would have been simpler and would have lost it.

**145. (M9b) How do you keep a custom dare secret from the other players?** The server builds the room snapshot once and sends it to everyone, so the list is not in it, only the counts. The host's connection gets a second copy that also carries the list. A socket test checks that a guest's messages never contain the text.

**146. (M9b) Why can't a game start with "Our own" and an empty list?** A truth or a dare would be asked for and nothing could be drawn, which stalls the turn. The server checks at the start and when the setting is switched mid-game, and names what is missing ("at least one dare") instead of failing later.

**147. (M9b) The commands have a 4 KB frame limit. How do you send 40 questions?** One at a time. Add and remove are small commands, each well under the limit, so no special case was needed for a large payload.

**148. (M9c) How do you measure usage without analytics tools or tracking?** The server already sees every join, game start, chat and reaction, so it adds one to a counter in its own storage. One row per day, metric and key, in a small Durable Object. No cookies, no third party, nothing about a person.

**149. (M9c) The owner asked to read the chats. Why didn't you build that?** Because the privacy page tells players chat is never saved and disappears with the room. Storing it would quietly break that promise. The honest options are counts now, or a visible change to the policy with consent and a retention limit if the owner really wants it.

**150. (M9c) How do you keep the statistics from slowing a game down?** The call runs after the response is sent, errors are swallowed, and a variable switches it off. A game never waits for, or fails because of, a counter.

**151. (M9c) How is the owner's page protected on a public site?** The route does not exist (404) until a secret of at least 32 characters is set. The token is compared after hashing both sides, so timing tells nothing, and the page never stores it.

**152. (M9d) Durable Objects can't be listed. How does the list of open rooms work?** One more object, the directory. Each open room pushes its own row when something changes and removes it when it fills, starts or closes. Rows also expire, so a lost message cannot leave a dead room listed for ever.

**153. (M9d) How do you stop an unapproved person seeing the game?** A request is not a player. It gets a token but no snapshot, chat or reactions, and the server only sends the list of requests to the host.

**154. (M9d) Publishing room codes changes the threat model. What broke?** Connection slots: strangers could open sockets and never say hello, locking the host out. Now a full room drops its oldest silent socket, counts closing sockets against a ceiling, and limits new connections per address. A test filled a room with silent sockets and failed on the old code.

**155. (M9d) Why is blocking only best-effort?** It remembers a hashed random ID from the browser. Anything stronger would need accounts or stored IP addresses, and the privacy page promises neither. The page says so plainly.

**156. (M9d) Why no 18+ or photos in open rooms?** Ages are self-declared and nobody checks pictures. With strangers, the cost of being wrong is much higher than among friends who shared a code.

**157. (M9e) A feature passed its tests but the owner said it "was not there". Why?** The test chose "Our own" in the lobby. During a game the room rejects the switch while the list is empty, and the list editor only appeared after the switch, so neither could happen first. Testing the path a real host takes, mid-game, found it.

**158. (M9f) Two players send a question at the same moment. What happens?** The room's object handles one command at a time, so the first is applied and the second gets "someone else asked first". No lock or timestamp comparison is needed.

**The phone app and the website: what do they share?** The rules, the protocol, the connection code and the functions that decide which buttons a player sees. Only the screens are written twice, because React Native has its own components. So a rule change reaches both at once, and the server cannot tell a phone from a browser apart from the origin it sends.

## 5. STAR stories (fill in as milestones complete)
| Milestone | Situation | Task | Action | Result |
|---|---|---|---|---|
| M2 Room DO | Rooms must survive eviction without corrupting a game | Persist and recover state with free-tier write limits | Write-through to one hot row; `cmdId` results in the same write | **[RESULT]** |
| M5 Entry flows | The owner found five of six themes flat; the first Lighthouse run scored 66-74 | Make the themes distinctive without breaking contrast, and bring performance up | Decoration layers via masks and pseudo-elements, axe over every theme, font preload, lazy panel, compressed local server | Themes reviewed in 24 screenshots, axe clean, performance 86 (gate 90, documented) |
| M6 Tab guard and mobile | One browser could act as two players; the site had never been checked on small phones | Prevent double seats without accounts, and prove every screen works on a phone | Web Locks queue with steal, device binding, a 30-screen mobile audit across six sizes and six themes, axe on room screens | Second tab held back and promoted correctly, 43 of 43 lobby checks, 294 mobile visits clean, 144 room accessibility checks clean |
| M7 Spinners | Devices must show the same result in different themes and motion settings | Synchronized animation | Server-set angle and times, a pure time-to-angle function, clock offset, three skins | Same player and angle on three devices for all three tools (33 of 33 checks), reveal within 700 ms, reload mid-spin agrees |
| M10 Capacity | Estimates may be wrong | Compare estimates to dashboards | Capacity test (load script against a local Worker, then production smoke) | **[RESULT]** |

## 6. Glossary
See [PROJECT.md §18](PROJECT.md).

**120. (M8h) How is the shareable results picture made without a server?** On the phone, with a canvas: it draws the background, the title, the winner and the ranking using the theme's colour variables, turns it into a PNG and passes it to the browser's share sheet (`navigator.share` with a file). Where sharing files is not supported it downloads the picture and copies the text. No image ever leaves the device unless the person shares it, and the server does no image work, which keeps the free tier safe.

**121. (M8h) Why do skips and passes depend on the number of turns?** A fixed allowance does not fit every game: two skips are generous in a 5-turn game and stingy in a 50-turn one. The helper `limitsForTurns` is a single pure function used by both the create wizard and the lobby, so the rule lives in one place, is unit tested against the schema, and the host can still override the result.

**159. (M9h) Tell me about a bug your tests missed.** "Ask your own" gave its box the same React key as the Answer box beside it. On separate phones only one of them is ever on screen, so every check passed; on a shared phone both show, and React left a dead second Answer button and an answer box that would not close. Production React is silent about duplicate keys. The fix is a distinct key per box, and the browser check now has a shared-phone section that failed on the old build first. Lesson: test every mode a screen can be in, not only every feature.

**160. (M9i) You tried to hack your own game. What held and what did not?** Held: a guest cannot send host commands, take another seat with a made-up or borrowed token, act in someone else's turn, ask twice, or read anyone's token; oversized and malformed frames are refused and a flood closes the socket; a script tag in chat is shown as text. Missing: the pages sent no protective headers, so the site could be put inside another site's frame, and room codes could be guessed without limit. Both are fixed: `vercel.json` headers (the local test server sends the same ones, so a policy that breaks a page fails a check), and a per-address limit on lookups and photos. Still true: two players may use the same nickname, anyone with a code can join a private room, and age is self-declared.

**161. (M9i) Why is the rate limit only "best effort"?** It is a counter in the memory of one Worker isolate, so an attacker spread over many places gets one allowance in each. It stops a single script cheaply and stores nothing about anyone. A strict global limit would need a Durable Object per address, which costs a request on every lookup.
