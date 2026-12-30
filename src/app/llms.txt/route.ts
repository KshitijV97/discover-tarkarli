import { guides } from "@/content/guides";
import { llmsText } from "@/lib/llms";
import { listPublishedListings } from "@/lib/server/platform-listings-repo";

export const dynamic = "force-dynamic";

/** A plain summary of the site for AI assistants (llmstxt.org). Public facts only, the same as on the pages. */
export async function GET() {
  const text = llmsText(await listPublishedListings("stay", "food", "shop", "experience"), guides);
  return new Response(text, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
