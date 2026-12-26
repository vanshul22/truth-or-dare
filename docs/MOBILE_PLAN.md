# Mobile app plan (React Native)

Status (25 December 2026): **A0 done**, checked on a real Android phone. **A1** (create, join, lobby) and **A2** (spinner, turns, answers, own questions, results) and **A3** (chat, reactions, pictures, open rooms) and **A4** (themes, sound, vibration, settings, invite links) are built and waiting for that check. 18+ rooms stay on the website. See [../mobile/README.md](../mobile/README.md).

## Approach

- **Expo (SDK 58, React Native 0.88) with TypeScript**, in a `mobile/` folder of this repo.
- **Same server.** The app talks to the existing Cloudflare Worker, so phone app and website players share rooms.
- **Android first.** iPhone later, because it needs a paid Apple account.

## What is reused and what is rebuilt

| Part | Plan |
|---|---|
| `shared/` (rules, protocol, settings) | Reused |
| `worker/` (server, prompts, bot) | Reused. It requires an `Origin` header on WebSockets, so the app's requests must be checked and allowed. |
| `src/realtime` (connection, reconnect) | Mostly reused. The tab guard is web only and is dropped. |
| `src/stores`, `src/prefs` | Logic reused, `localStorage` swapped for phone storage |
| Screens, styling, spinners, illustrations, themes | **Rebuilt** in React Native. This is most of the work. |

## Stages

| Stage | Result | Check |
|---|---|---|
| A0 | Empty app opens on your phone and reaches the server | Health check on the phone |
| A1 | Home, create, join, lobby | One phone app and one browser in the same room |
| A2 | Spinner, turn, truth or dare, answers | Full turn across app and browser |
| A3 | Chat, pictures, bot, public rooms, results | Feature match with the website |
| A4 | Themes, sound, vibration, share links that open the app | Real-phone test |
| A5 | Android build and release | Depends on the decisions below |

Invite links: the app accepts `truthordare://room?code=…` and the website's `/room?code=…`. Android opens a website link in the app only after A5, when the built app has a signing key and the site publishes its fingerprint in `/.well-known/assetlinks.json`. Expo Go cannot do it.

## Laptop setup

Recommended: **build in the cloud, test on a real Android phone.** No Android Studio.

| Need | State |
|---|---|
| Node 22.13 or newer | Installed (22.22.0) |
| pnpm, Git | Installed |
| Free space on D: (about 5 GB for the app's packages) | Done (81 GB free) |
| Expo Go from Google Play, on your phone | To get |
| Free Expo account (cloud builds, about 15 Android builds a month on the free plan) | To create |
| Phone and laptop on the same Wi-Fi, or a USB cable | To have |

Only if you want builds on the laptop instead: JDK 17 (you have 25), Android Studio with SDK Platform 37 and Build-Tools. This needs a lot of space (C: has 16 GB free) and builds would be slow on this processor (i5-6300U).

## Decisions needed before release (not before starting)

1. **18+ decks and the app stores.** Google Play says: "We don't allow apps that contain or promote sexual content or profanity". Apple rule 1.1.4 bans overtly sexual material. The extreme 18+ decks would very likely be rejected.
   - a) Store app without 18+ decks; the website keeps them. **Recommended.**
   - b) No store; offer the Android APK as a download with everything. Google is adding developer verification for installs outside the store, so check the India date first.
2. **Cost.** Google Play has a one-time fee (reported as $25). Apple charges a yearly fee (about $99). Both break the "no paid services" rule. An APK download costs nothing.
3. **Play testing rule.** A new personal account needs 12 testers opted in for 14 days in a row before going public.
4. **Your details.** A store listing shows some developer details publicly. Check exactly which before registering.
5. **Chat and public rooms.** Apple requires filtering, reporting, blocking and published contact details for user content. Check each against the app before an iPhone release.

## Not verified

- Whether an iPhone can be tested without a paid Apple account.
- The store fees, and the India date for developer verification.

## Sources

- https://docs.expo.dev/versions/latest/
- https://docs.expo.dev/get-started/set-up-your-environment/
- https://support.google.com/googleplay/android-developer/answer/9878810
- https://developer.apple.com/app-store/review/guidelines/
- https://support.google.com/googleplay/android-developer/answer/14151465
