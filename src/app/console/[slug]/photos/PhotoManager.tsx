"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { img } from "@/lib/images";
import { MAX_PHOTOS, type PhotoMove } from "@/lib/listing-photos";
import { shrinkPhoto } from "@/lib/shrink-photo";
import { addPhotoAction, movePhotoAction, removePhotoAction, type PhotoResult } from "./actions";

interface Props { slug: string; title: string; initial: string[]; canUpload: boolean }

const LOST = "No answer from the site. Check your connection, then reload the page to see what was saved.";

export function PhotoManager({ slug, title, initial, canUpload }: Props) {
  const [photos, setPhotos] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [removing, setRemoving] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const room = MAX_PHOTOS - photos.length;

  async function send(call: () => Promise<PhotoResult>): Promise<string | undefined> {
    try {
      const r = await call();
      if (r.photos) setPhotos(r.photos);
      return r.error;
    } catch {
      return LOST;
    }
  }

  async function change(call: () => Promise<PhotoResult>, done: string) {
    setBusy(true); setErrors([]); setStatus("");
    const error = await send(call);
    if (error) setErrors([error]); else setStatus(done);
    setBusy(false);
  }

  /** One at a time: a phone on mobile data copes better, and one bad photo does not lose the rest. */
  async function upload(files: File[]) {
    setBusy(true); setErrors([]);
    const problems = files.length > room ? [`Only the first ${room} were used: a listing can have ${MAX_PHOTOS} photos.`] : [];
    const batch = files.slice(0, room);
    let added = 0;
    for (const [i, file] of batch.entries()) {
      setStatus(`Uploading ${i + 1} of ${batch.length}…`);
      const small = await shrinkPhoto(file);
      if (!small) { problems.push(`${file.name}: this photo could not be opened. Try a JPEG or PNG.`); continue; }
      const data = new FormData();
      data.set("photo", small, "photo.jpg");
      const error = await send(() => addPhotoAction(slug, data));
      if (error) problems.push(`${file.name}: ${error}`); else added++;
      if (error === LOST) break;
    }
    setStatus(added ? `${added} ${added === 1 ? "photo" : "photos"} added.` : "");
    setErrors(problems); setBusy(false);
  }

  const move = (url: string, to: PhotoMove, done: string) => change(() => movePhotoAction(slug, url, to), done);
  const small = "!px-4";

  return (
    <section aria-label="Your photos" className="mt-6">
      {photos.length === 0 && <p className="rounded-card border border-border bg-surface p-5 text-sm text-muted">No photos yet. Guests look at photos first, so start with your best one.</p>}
      <ol className="space-y-5">
        {photos.map((url, i) => (
          <li key={url} data-testid="listing-photo" className="overflow-hidden rounded-card border border-border bg-surface">
            <div className="relative aspect-[4/3]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img(url, 800)} alt={`${title}, photo ${i + 1}`} loading="lazy" className="h-full w-full object-cover" />
              {i === 0 && <span className="absolute left-3 top-3 rounded-pill bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">Cover</span>}
            </div>
            <div className="flex flex-wrap gap-2 p-3" role="group" aria-label={`Photo ${i + 1}`}>
              {removing === url ? (
                <>
                  <p className="w-full text-sm">Remove this photo? It cannot be brought back.</p>
                  <Button type="button" className={small} disabled={busy} onClick={() => { setRemoving(null); void change(() => removePhotoAction(slug, url), "Photo removed."); }}>Yes, remove it</Button>
                  <Button type="button" variant="outline" className={small} autoFocus onClick={() => setRemoving(null)}>Keep it</Button>
                </>
              ) : (
                <>
                  {i > 0 && <Button type="button" variant="outline" className={small} disabled={busy} onClick={() => move(url, "cover", "This is now the cover photo.")}>Make cover</Button>}
                  {i > 1 && <Button type="button" variant="outline" className={small} disabled={busy} onClick={() => move(url, "earlier", `Moved to position ${i}.`)}>Move up</Button>}
                  {i < photos.length - 1 && <Button type="button" variant="outline" className={small} disabled={busy} onClick={() => move(url, "later", `Moved to position ${i + 2}.`)}>Move down</Button>}
                  <Button type="button" variant="ghost" className={small} disabled={busy || !canUpload} onClick={() => setRemoving(url)}>Remove</Button>
                </>
              )}
            </div>
          </li>
        ))}
      </ol>
      {/* Stays in reach of the thumb while scrolling. */}
      <div className="sticky bottom-0 -mx-4 mt-6 space-y-3 border-t border-border bg-background px-4 py-3">
        {errors.length > 0 && <div role="alert" className="space-y-1 rounded-md bg-danger/10 p-3 text-sm text-danger">{errors.map((e, i) => <p key={i}>{e}</p>)}</div>}
        <p role="status" className={status ? "rounded-md bg-success/10 p-3 text-sm text-success" : "sr-only"}>{status}</p>
        <input ref={picker} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" aria-label="Choose photos"
          onChange={(e) => { const files = Array.from(e.target.files ?? []); e.target.value = ""; if (files.length) void upload(files); }} />
        <Button type="button" block disabled={busy || !canUpload || room <= 0} onClick={() => picker.current?.click()}>
          {busy ? "Please wait…" : room <= 0 ? `All ${MAX_PHOTOS} photos used` : "Add photos"}
        </Button>
        {!canUpload && <p className="text-center text-sm text-muted">Photo uploads are not switched on yet.</p>}
      </div>
    </section>
  );
}
