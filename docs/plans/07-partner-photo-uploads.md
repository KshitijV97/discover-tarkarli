# 07 · Partner photo uploads from the console

> **Status: Draft.** Depends on: 02 (roles), and 03 for Listing photos (S4). Feature id: **F-MEDIA**.

## Problem
Today the Owner adds photos by putting originals in the gitignored `photos/` folder, editing `MANIFEST` in `scripts/site-photos.mjs`, running `npm run photos:upload` with a Supabase service key, and then editing `src/content/site.ts` or writing a migration for `rooms.photos`. Only a developer can do that. Each Partner must manage their own photos from the UI, on a phone, without help.

## Users and stories
- As a Partner owner or Manager, I add photos to a room from my phone's gallery or camera, see them right away on the room card, and put them in the order I want.
- As a Partner owner or Manager, I remove a photo, or swap it for a better one.
- As a Partner owner or Manager, I add a short description to each photo, which becomes its alt text.
- As a Partner owner or Manager, I crop a photo before saving it, for example to hide a number plate or a face.
- As a Partner owner or Manager, I manage the photos on my Partner site home page (hero, gallery, sections), not just room photos.
- As Staff, I can see photos but not change them.
- As a guest, photos load fast on a mobile connection and never reveal where or when they were taken (no EXIF/GPS).

## Scope
Upload, crop, describe, reorder and delete photos for rooms and for a Partner's site/Listing content. Server-side storage behind an interface, resized WebP output that `src/lib/images.ts` already understands, and an audit trail.

## Non-goals
Video (later, needs its own size and transcoding decisions). AI tagging or auto-captions. A shared stock library. Editing tools beyond crop and rotate.

## Decisions (made)
- **Who:** Partner owner and Manager can change photos. Staff are read-only. Platform staff can act through a support session (plan 02). Enforced server-side via `requireStaff()`/partner role checks, never in the UI alone.
- **Storage:** behind a `StorageProvider` interface (`put`, `delete`, `publicUrl`) in `src/lib/storage/`, with a Supabase Storage REST adapter first. No supabase-js, no Vercel-only APIs (portability rule). The service key stays server-side.
- **Output format:** same as `scripts/site-photos.mjs` today: auto-rotated, metadata stripped, WebP at 800/1200/1800/2400 px plus a 1600 px default, so `img()`/`srcSet()` keep working unchanged.
- **Paths:** `partners/<partner_id>/<kind>/<media_id>-<w>.webp`, so one Partner can never overwrite another's files.
- **Data:** a partner-owned `media` table (`partner_id`, `id`, `kind` room|site|listing, `owner_ref` such as the room id, `alt`, `sort`, `width`, `height`, `created_by`, `created_at`). `rooms.photos` is then derived from it, or replaced by it in a later migration. It goes into the isolation suite.
- **Audit:** uploads, deletes and reorders write to the admin audit log (`0005_admin_audit_log.sql`).

## Slices

### S1 · Storage interface and image pipeline — `todo`
- **Changes:** `StorageProvider` interface and Supabase adapter. A pure function that turns an image buffer into the WebP set (moved out of `scripts/site-photos.mjs`, which then reuses it). Limits on type (JPEG, PNG, HEIC, WebP) and size.

| TC | Case | Level | Suite |
|---|---|---|---|
| TC-MEDIA-01 | A JPEG with EXIF GPS and a rotation flag comes out upright, as WebP at every width, with no metadata | unit | S |
| TC-MEDIA-02 | A file that isn't an image, or is over the size limit, is rejected with a clear reason | unit | N |
| TC-MEDIA-03 | The Supabase adapter uploads, returns a public URL, and deletes (against a fake HTTP server) | unit | N |

### S2 · Media table and upload API — `todo` (depends S1, plan 01)
- **Changes:** Migration for `media` (partner-owned). `POST/PATCH/DELETE /api/partner/[slug]/media` with zod input, role checks and audit entries. Room cards read photos from `media`.

| TC | Case | Level | Suite |
|---|---|---|---|
| TC-MEDIA-04 | A Manager uploads a room photo and it shows first on that room's card | int | S |
| TC-MEDIA-05 | Staff and guests get 403 on upload, reorder and delete | int | S |
| TC-MEDIA-06 | A Partner can't read, change or delete another Partner's media (isolation meta-test) | int | S |
| TC-MEDIA-07 | Deleting a photo removes every width from storage and the row from `media` | int | N |
| TC-MEDIA-08 | Reordering is saved and the room card follows the new order | int | N |

### S3 · Room photos screen in the Partner console — `todo` (depends S2)
- **Changes:** On the room edit screen: add from gallery or camera, crop and rotate, alt text, drag to reorder (with up/down buttons for accessibility), delete with confirm, upload progress. Mobile-first, 44 px targets.

| TC | Case | Level | Suite |
|---|---|---|---|
| TC-MEDIA-09 | On a 375 px phone, a Manager adds a photo from the camera, crops it and saves; it appears on the public room card | e2e/manual | S |
| TC-MEDIA-10 | Reorder works by drag and by buttons, and with a keyboard | e2e | N |
| TC-MEDIA-11 | A failed upload shows a retry and leaves no half-saved photo | e2e | N |

### S4 · Site and Listing photos — `todo` (depends S3, plan 03 Listings)
- **Changes:** Move the photo slots in `src/content/site.ts` (hero, experiences, gallery, booking banner, pets) into data, editable from the same photo screen. Unfilled slots fall back to today's defaults.

| TC | Case | Level | Suite |
|---|---|---|---|
| TC-MEDIA-12 | A Manager replaces a hero slide and the Partner site home shows it without a deploy | int/e2e | S |
| TC-MEDIA-13 | A slot left empty shows the default photo | int | N |

## Open questions (refine before Ready)
1. Where does resizing run? Phone photos are 3–9 MB, above the ~4.5 MB request limit on Vercel functions. Default: the browser shrinks the photo to at most 2400 px before upload (which also drops EXIF); the server makes the WebP widths with `sharp` and verifies again that no metadata is left.
2. How many photos per room and per Listing, and what's the largest allowed upload? Default: 12 per room or Listing, 15 MB per original before shrinking.
3. Should new uploads be moderated by Platform staff before going public? Default: no, publish right away; Platform staff can remove a photo through a support session.
4. Do we keep the originals? Default: no, keep only the resized WebP set, to save storage and avoid storing EXIF.
5. Cache headers: today the bucket serves `no-cache`. Default: content-addressed file names (the `media_id` changes on replace) with a one-year cache.
6. Once S3 is live, does `npm run photos:upload` stay as an Owner tool, or go away? Default: keep it for bulk imports, built on the S1 pipeline.

## Done when
S1–S4 are `done`. F-MEDIA is Built, and [admin.md](../admin.md) and [design-system.md](../design-system.md) describe uploading photos from the console instead of the script.
