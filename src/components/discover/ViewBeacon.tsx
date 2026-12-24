"use client";

import { useEffect } from "react";

/** Tells the server a listing page was opened. Sent by the browser, so cached pages and link prefetches count correctly. */
export function ViewBeacon({ slug }: { slug: string }) {
  useEffect(() => {
    navigator.sendBeacon?.(`/api/views/${slug}`);
  }, [slug]);
  return null;
}
