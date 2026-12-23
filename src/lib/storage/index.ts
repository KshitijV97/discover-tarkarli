import "server-only";

/**
 * Where uploaded photos are kept. Off (null) until a provider is configured, so screens can say so.
 * To move to S3, R2 or a disk: implement `StorageProvider` and return it from `storage()`.
 *
 * Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (server only, never sent to the browser).
 */
export interface StorageProvider {
  put(path: string, data: Buffer, contentType: string): Promise<void>;
  /** Deletes every path. A path that is already gone is not an error. */
  remove(paths: string[]): Promise<void>;
  publicUrl(path: string): string;
}

const BUCKET = "site-photos"; // public; created by `npm run photos:upload`

/** Supabase Storage over plain HTTP (no supabase-js, see docs/architecture.md). */
function supabaseStorage(projectUrl: string, key: string): StorageProvider {
  const base = `${projectUrl.replace(/\/(rest\/v1\/?)?$/, "")}/storage/v1/object`;
  // Legacy service_role keys are JWTs and also go in Authorization; sb_secret_ keys go in apikey only.
  const auth: Record<string, string> = { apikey: key, ...(key.startsWith("eyJ") ? { authorization: `Bearer ${key}` } : {}) };
  const call = async (what: string, url: string, init: RequestInit) => {
    const res = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`photo storage: ${what} failed with HTTP ${res.status}`);
  };
  return {
    // Names are never reused, so browsers may keep a photo for a year.
    put: (path, data, contentType) => call("upload", `${base}/${BUCKET}/${path}`, {
      method: "POST", headers: { ...auth, "content-type": contentType, "cache-control": "max-age=31536000" }, body: new Uint8Array(data),
    }),
    remove: (paths) => call("delete", `${base}/${BUCKET}`, {
      method: "DELETE", headers: { ...auth, "content-type": "application/json" }, body: JSON.stringify({ prefixes: paths }),
    }),
    publicUrl: (path) => `${base}/public/${BUCKET}/${path}`,
  };
}

export function storage(): StorageProvider | null {
  const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
  return url && key ? supabaseStorage(url, key) : null;
}
