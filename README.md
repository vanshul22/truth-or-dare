# Truth or Dare

A free, real-time multiplayer Truth or Dare party game for the browser. Guest-first (a nickname is enough), server-authoritative, and designed to run entirely on free tiers.

**Status:** under construction. See [docs/PROJECT.md](docs/PROJECT.md) for the architecture, roadmap and live milestone status, and [docs/INTERVIEW_GUIDE.md](docs/INTERVIEW_GUIDE.md) for a Q&A guide to the project.

## Architecture in one paragraph

A static Next.js site (Vercel) talks to a Cloudflare Worker. Each game room is a SQLite-backed Durable Object that owns the authoritative state, persists it before every broadcast, and sends full snapshots to all connected players over hibernatable WebSockets. No database, no Redis.

## Development

Requires Node 22+ and pnpm.

```bash
pnpm install
pnpm verify        # typecheck + lint + unit tests (runs before every commit)
pnpm dev           # Next.js dev server
pnpm dev:worker    # Cloudflare Worker (local Durable Objects)
```

## License

To be decided by the owner before the first public release.
