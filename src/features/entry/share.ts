import { joinHref } from "./constants";

/** The link a host shares. Built from the configured site address so it is right in every environment. */
export function inviteLink(siteUrl: string, code: string): string {
  return `${siteUrl.replace(/\/+$/, "")}${joinHref(code)}`;
}

export type ClipboardLike = { writeText(text: string): Promise<void> };

/** True when the text reached the clipboard. Some browsers refuse (no permission, insecure page). */
export async function copyText(text: string, clipboard: ClipboardLike | undefined): Promise<boolean> {
  try {
    if (!clipboard) return false;
    await clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
