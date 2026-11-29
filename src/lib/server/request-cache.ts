import "server-only";
import * as React from "react";

type AnyFn = (...args: never[]) => unknown;

/**
 * Per-request memoisation using React's `cache()`.
 *
 * Next.js bundles a React build that has `cache`, but plain React 18.3 (what Vitest and scripts
 * load) does not. There it falls back to the function itself, so behaviour is the same, just
 * without the per-request dedupe.
 */
export function requestCache<T extends AnyFn>(fn: T): T {
  const c = (React as unknown as { cache?: <F extends AnyFn>(f: F) => F }).cache;
  return typeof c === "function" ? c(fn) : fn;
}
