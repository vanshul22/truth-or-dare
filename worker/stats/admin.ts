import { STATS_DEFAULT_DAYS, STATS_RETENTION_DAYS } from "@shared/protocol/stats";
import { ERROR_CODE } from "@shared/protocol/errors";
import { errorBody, HEADER, HEADER_VALUE, HTTP_ERROR, HTTP_STATUS, jsonResponse as json } from "../http";
import { constantTimeEqual, sha256Hex } from "../room/tokens";
import { STATS_OBJECT_NAME } from "./StatsDO";

/** A shorter secret is refused outright, so a weak token can never switch the route on. */
export const ADMIN_TOKEN_MIN_LENGTH = 32;

/** `GET /v1/admin/stats?days=14` with `Authorization: Bearer <ADMIN_TOKEN>`. Without the secret set, the route does not exist. */
export async function handleAdminStats(request: Request, env: Env, url: URL, cors: Record<string, string>): Promise<Response> {
  const secret = env.ADMIN_TOKEN;
  if (secret === undefined || secret.length < ADMIN_TOKEN_MIN_LENGTH) {
    return json(errorBody(HTTP_ERROR.NOT_FOUND, "No such route."), HTTP_STATUS.NOT_FOUND, cors);
  }
  const header = request.headers.get(HEADER.AUTHORIZATION) ?? "";
  const given = header.startsWith(HEADER_VALUE.BEARER_PREFIX) ? header.slice(HEADER_VALUE.BEARER_PREFIX.length) : "";
  // Hash both sides so the comparison always looks at the same length.
  const matches = constantTimeEqual(await sha256Hex(given), await sha256Hex(secret));
  if (!matches) return json(errorBody(ERROR_CODE.NOT_ALLOWED, "Not allowed."), HTTP_STATUS.FORBIDDEN, cors);

  const asked = Number(url.searchParams.get("days") ?? STATS_DEFAULT_DAYS);
  const days = Number.isInteger(asked) ? Math.min(Math.max(asked, 1), STATS_RETENTION_DAYS) : STATS_DEFAULT_DAYS;
  const report = await env.STATS.get(env.STATS.idFromName(STATS_OBJECT_NAME)).report(days);
  return json(report, HTTP_STATUS.OK, cors);
}
