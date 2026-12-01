import type { MetadataRoute } from "next";

/** Keeps crawlers off the tracked redirect links, so they never count as taps. */
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", allow: "/", disallow: ["/go/", "/admin", "/api/"] }] };
}
