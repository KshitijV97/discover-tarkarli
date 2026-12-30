import { serializeJsonLd, type JsonLd as Data } from "@/lib/structured-data";

/** Facts about the page for search engines and AI assistants. Nothing shows on screen. */
export function JsonLd({ data }: { data: Data | Data[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }} />;
}
