import "server-only";
import { currentPartnerId, partnerSql, scoped } from "./db";
import { requestCache } from "./request-cache";
import { parseSettings, type AppSettings } from "@/lib/settings";
import type { ThemeOverride } from "@/theme/theme.config";

// React cache(): the layout and the page both ask for settings in one render; run the query once.
// It only dedupes within a single request, so admin edits are never stale.
export const getSettings = requestCache(scoped(async (): Promise<AppSettings> => {
  const rows = await partnerSql()<{ key: string; value: unknown }[]>`select key, value from settings where partner_id = ${currentPartnerId()}`;
  return parseSettings(rows.map((r) => ({ key: r.key, value: unwrapJson(r.value) })));
}));

/** Optional theme override stored in settings (key "theme"). Never throws. */
export const getThemeOverride = scoped(async function getThemeOverride(): Promise<ThemeOverride | null> {
  try {
    const [row] = await partnerSql()<{ value: ThemeOverride }[]>`select value from settings where partner_id = ${currentPartnerId()} and key = 'theme'`;
    const v = unwrapJson(row?.value);
    return v && typeof v === "object" ? (v as ThemeOverride) : null;
  } catch {
    return null; // DB unreachable → fall back to the file theme
  }
});

/**
 * Before 2026-11-24 the admin saved settings as a JSON *string* inside jsonb
 * (double-encoded). Read those rows as the object they were meant to be.
 */
function unwrapJson(v: unknown): unknown {
  if (typeof v !== "string") return v;
  try { return JSON.parse(v); } catch { return v; }
}
