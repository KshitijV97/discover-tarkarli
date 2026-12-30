import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/structured-data";

/**
 * Keeps crawlers off the tracked redirect links, so they never count as taps. Search engines and AI assistants
 * may read every public page (ADR 041). Cloudflare can add its own rules in front of these: see docs/runbook.md.
 */
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", allow: "/", disallow: ["/go/", "/admin", "/api/"] }], sitemap: absoluteUrl("/sitemap.xml") };
}
