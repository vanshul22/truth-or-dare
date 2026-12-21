/** Secrets are set in Cloudflare (`wrangler secret put`), not in wrangler.jsonc, so `wrangler types` cannot see them. */
interface Env {
  /** Lets the owner read the usage counts. Unset (or shorter than 32 characters) means the stats route does not exist. */
  ADMIN_TOKEN?: string;
}
