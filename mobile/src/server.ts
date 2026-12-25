import { healthResponseSchema } from "../../shared/protocol/health";
import { ROUTE } from "../../shared/protocol/routes";
import { SERVER_URL } from "./config";

const TIMEOUT_MS = 8_000;

/** Whether the game server answers, and speaks a protocol this app can read. */
export async function serverIsUp(): Promise<boolean> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${SERVER_URL}${ROUTE.HEALTH}`, { signal: abort.signal });
    return response.ok && healthResponseSchema.safeParse(await response.json()).success;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
