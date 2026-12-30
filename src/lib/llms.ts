import { brand } from "@/content/brand";
import { guidePath, type Guide } from "@/content/guides";
import { acLabel, listingPath, priceFromLabel, roomsLabel, TYPE_LABEL, type Listing } from "@/lib/listings";
import { absoluteUrl } from "@/lib/structured-data";

/** One line of plain text: Partners write their own listings, so nothing they type may add a heading or a link. */
const plain = (s: string) => s.replace(/[\s#[\]<>()`*]+/g, " ").trim();

function line(l: Listing): string {
  const facts = [TYPE_LABEL[l.partnerType], l.area, roomsLabel(l.roomCount), acLabel(l.ac), priceFromLabel(l.priceFrom, l.partnerType), l.bookPath ? "books online" : "contact directly"];
  return `- [${plain(l.title)}](${absoluteUrl(listingPath(l))}): ${plain(l.summary)} Facts: ${plain(facts.filter(Boolean).join(", "))}.`;
}

/** The text at /llms.txt (pure). */
export function llmsText(listings: Listing[], guides: readonly Guide[]): string {
  const block = (title: string, lines: string[]) => (lines.length ? ["", `## ${title}`, "", ...lines] : []);
  return [
    `# ${brand.name}`, "", `> ${brand.description}`, "",
    "Tarkarli is a beach village near Malvan in Sindhudurg district, Maharashtra, India. Guests deal with each business directly, and a basic listing is free for the business. Prices are in Indian rupees and exclude any tax.",
    ...block("Places to stay", listings.filter((l) => l.partnerType === "stay").map(line)),
    ...block("Food, shops and experiences", listings.filter((l) => l.partnerType !== "stay").map(line)),
    ...block("Travel guides", guides.map((g) => `- [${g.title}](${absoluteUrl(guidePath(g))}): ${g.answer}`)),
    ...block("For businesses", [`- [List your business](${absoluteUrl("/partners")}): how a local business joins`]),
    "",
  ].join("\n");
}
