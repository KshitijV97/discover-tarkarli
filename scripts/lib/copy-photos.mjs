// Copies every file of the public photo bucket from one Supabase project to another (plain HTTP, no supabase-js).
const BUCKET = "site-photos";
const base = (p) => `${p.url.replace(/\/(rest\/v1\/?)?$/, "")}/storage/v1`;
// Legacy keys are JWTs and also go in Authorization; sb_secret_ keys go in apikey only.
const auth = (p) => ({ apikey: p.key, ...(p.key.startsWith("eyJ") ? { authorization: `Bearer ${p.key}` } : {}) });

async function call(p, path, init = {}) {
  const res = await fetch(`${base(p)}/${path}`, { ...init, headers: { ...auth(p), ...init.headers }, signal: AbortSignal.timeout(30_000) });
  return res;
}
const json = (body) => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

/** Every file path in the bucket. Folders come back with a null id. */
export async function listPhotos(p, prefix = "") {
  const found = [];
  for (let offset = 0; ; offset += 100) {
    const res = await call(p, `object/list/${BUCKET}`, json({ prefix, limit: 100, offset, sortBy: { column: "name", order: "asc" } }));
    if (!res.ok) throw new Error(`could not list photos: HTTP ${res.status}`);
    const page = await res.json();
    for (const f of page) {
      const path = prefix ? `${prefix}/${f.name}` : f.name;
      if (f.id === null) found.push(...(await listPhotos(p, path))); else found.push(path);
    }
    if (page.length < 100) return found;
  }
}

/** Safe to repeat: existing files are overwritten with the same content. */
export async function copyPhotos(from, to) {
  const bucket = await call(to, `bucket/${BUCKET}`);
  if (!bucket.ok) {
    const made = await call(to, "bucket", json({ id: BUCKET, name: BUCKET, public: true }));
    if (!made.ok) throw new Error(`could not create the photo bucket: HTTP ${made.status}`);
  }
  const paths = await listPhotos(from);
  for (const path of paths) {
    const src = await fetch(`${base(from)}/object/public/${BUCKET}/${path}`, { signal: AbortSignal.timeout(30_000) });
    if (!src.ok) throw new Error(`could not read ${path}: HTTP ${src.status}`);
    const put = await call(to, `object/${BUCKET}/${path}`, {
      method: "POST", body: Buffer.from(await src.arrayBuffer()),
      headers: { "content-type": src.headers.get("content-type") ?? "image/webp", "cache-control": "max-age=31536000", "x-upsert": "true" },
    });
    if (!put.ok) throw new Error(`could not write ${path}: HTTP ${put.status}`);
  }
  const copied = new Set(await listPhotos(to));
  const missing = paths.filter((p) => !copied.has(p));
  if (missing.length) throw new Error(`${missing.length} photos are missing after the copy, first: ${missing[0]}`);
  return paths.length;
}
