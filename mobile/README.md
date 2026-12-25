# Truth or Dare: phone app

An Expo (React Native) app that uses the same game server as the website. Plan and stages: [../docs/MOBILE_PLAN.md](../docs/MOBILE_PLAN.md).

## Run it on your Android phone

1. Install **Expo Go** from Google Play.
2. Put the phone and the laptop on the same Wi-Fi.
3. In a terminal:

   ```sh
   cd mobile
   npx expo start
   ```

4. Scan the QR code with Expo Go. If Windows asks about the firewall, allow Node.js on private networks.

If the phone cannot connect, run `npx expo start --tunnel` instead.

## What works

Create or join a room, lobby, spin, truth or dare, answers, your own question, timer, pause, results. Not yet: chat, pictures, public rooms, 18+ decks, themes and sound.

## Develop

- `pnpm install` inside `mobile/` (it is separate from the website's install).
- `pnpm typecheck`
- Game rules, protocol and colours are imported from `../shared` and `../src/theme`; change them there.
