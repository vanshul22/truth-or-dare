"use client";

import { useSyncExternalStore } from "react";
import { ADULT_ACCESS_VALUE, QUERY } from "./constants";

/** True when a query string carries the private parameter that unlocks the 18+ options. Nothing on the site links to it. */
export function hasAdultAccess(search: string): boolean {
  return new URLSearchParams(search).get(QUERY.ADULT_ACCESS) === ADULT_ACCESS_VALUE;
}

const subscribe = () => () => {};

/** Whether this page was opened with the private 18+ parameter. False on the server and while hydrating. */
export function useAdultAccess(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => hasAdultAccess(window.location.search),
    () => false,
  );
}
