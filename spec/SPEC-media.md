# Spec: Media (Slice 2, R1) — V1

Status: **proposed** (awaiting Human review)
Module id: `media` · Capability map: `spec/capability-map.md` (approved)
Builds on: Slice 1 + R1 Customers + Lifecycle + Editing (`481205d`)

## Objective

Give photos proper metadata and workflows: **captions/descriptions**, uploads
from **camera, gallery, file picker, and clipboard paste**, **delete**, a
**full-screen lightbox**, and **client-side compression** so originals stay
thumbnail-ready and the board stays fast. Photo storage stays on the existing
`orders.photos` files; a new `order_photos` collection adds metadata
(caption, sort) keyed by order + filename — additive, no re-upload of existing
photos (capability-map decision 3).

### User stories

1. As the owner, I upload a reference photo from my phone's camera, the gallery,
   a file picker, or by pasting from the clipboard.
2. As the owner, I add or edit a caption/description on any photo.
3. As the owner, I click a photo and see it full-screen (lightbox) with its
   caption; arrow keys move between photos; Escape closes.
4. As the owner, I delete a photo I no longer need.
5. Large phone photos are downscaled automatically before upload so the board
   and drawer stay fast.

## Current behaviour

- Photos are PB file attachments on `orders.photos` (multiple-file field).
- Upload: drag-drop or click-to-browse in the create modal and drawer
  (`DropZone`); remove keeps remaining files (`uploadOrderPhotos` /
  `removeOrderPhoto`).
- Board card shows the primary thumbnail via `_thumb` URL + photo count;
  drawer shows an enlarged inline preview with filename as the only "caption".
- No captions, no camera capture, no clipboard paste, no lightbox, no
  compression; originals upload as-is.

## New behaviour

### Schema (additive)

New `order_photos` collection:

| Field | Type | Notes |
|---|---|---|
| `order` | relation → `orders` | required |
| `filename` | text | the file's name inside `orders.photos` (storage stays there) |
| `caption` | text | optional description, 0–500 chars |
| `sort` | number | ordering within the order, default follows upload sequence |

One row per photo file. Backfill: migration creates rows for every existing
`orders.photos` entry (`sort` = current index). Deleting a photo removes its
file from `orders.photos` **and** its row (API does both atomically-ish: file
update first, then row; orphan rows tolerated and cleaned lazily).

### Upload sources

- Existing: drag-drop + click-to-browse.
- **Camera:** a second input with `capture="environment"` (mobile browsers open
  the camera; desktop treats it as a file picker).
- **Clipboard paste:** `paste` event on the DropZone/board drawer extracts
  `image/*` items into the same pipeline.

### Compression

- Before upload, files over a size threshold (default **1.5 MB**) are
  downscaled client-side (canvas) to max dimension **1600 px**, JPEG quality
  **0.85**; files under the threshold upload untouched.
- Pure browser APIs; **no new dependencies**. Failure to compress falls back
  to the original file.

### Captions

- Drawer photo preview gains a caption line; click **Edit** → inline textarea →
  Save (optimistic) / Cancel. Board tooltips/toasts unaffected.
- Empty captions fall back to the filename (current behaviour).

### Lightbox

- Click the drawer preview → full-screen overlay (single image + caption,
  prev/next arrows among that order's photos, Escape/backdrop/button close,
  keyboard focus trapped, restored on close).
- Lazy-loaded image (already the drawer pattern); board thumbnails unchanged.

### API

- `listOrderPhotos(orderId)` / map rows with the order detail.
- `upsertOrderPhotoMeta(orderId, filename, { caption })`.
- `deleteOrderPhoto(orderId, filename, existing)` — existing remove + row delete.
- `uploadOrderPhotos` extended to create metadata rows for new files.
- `order_photos` fetch merged into `getConsignmentDetail`; fixtures-safe
  (fixtures mode keeps an in-memory caption store); unique `requestKey`s.

## Commands

```
Dev:    npm run dev
Build:  npm run build
Lint:   npm run lint
Test:   npm test
```

## Project structure

```
pb_migrations/                       → order_photos collection + backfill
src/lib/photos.js                    → compression + caption validation helpers + tests
src/lib/api.js                       → metadata CRUD + delete + detail merge
src/components/DropZone.jsx          → camera input + clipboard paste
src/components/PhotoLightbox.jsx     → full-screen viewer
src/components/DetailDrawer.jsx      → caption edit/apply, lightbox trigger
src/App.jsx                          → handlers wiring (PB + fixtures)
scripts/verify-orderphotos-migration.mjs
```

## Code style

- Pure helpers (compress decision, caption trim/validate) in `src/lib/photos.js`.
- Components render; API owns persistence. Tokens only; no raw hex.
- No new dependencies; browser-native canvas/lightbox.

## Testing strategy

- **Unit:** compression decision (threshold/dimension/quality), caption
  validation, backfill row mapping.
- **API:** metadata upsert/delete, upload creates rows, delete removes file +
  row, detail merge, fixtures-safe.
- **Component:** DropZone camera input present + paste handler, caption
  edit/save/cancel, lightbox open/next/prev/Escape/focus trap/restore.
- **Migration:** temp PB `--dir` up/down/up; every existing photo gets a row;
  no data loss; down removes only `order_photos`.
- Gates: `npm test && npm run lint && npm run build`; axe 0 both themes
  (lightbox included); dark default preserved.

## Boundaries

- **Always:** additive migration; captions optional; delete removes file + row;
  compression best-effort with original fallback; keyboard + AA.
- **Ask first:** moving file storage off `orders.photos`; image editing
  (crop/rotate); video/attachments other than images.
- **Never:** re-upload or mutate existing photo files during migration; commit
  `pb_data/` or secrets.

## Success criteria

1. Upload works from drag-drop, file picker, camera capture, and clipboard
   paste, in create modal and drawer.
2. Captions can be added/edited and persist; empty caption falls back to
   filename.
3. Delete removes the file and its metadata row; remaining photos unaffected.
4. Lightbox opens full-screen from the drawer preview with prev/next, Escape,
   focus trap + restore.
5. Files over the threshold are downscaled before upload; small files are
   untouched; failure falls back to original.
6. Existing photos are backfilled with metadata rows; nothing re-uploaded.
7. Board thumbnails/perf unchanged or better; images lazy-load.
8. Gates green; axe 0 both themes (board/drawer/lightbox); dark default
   preserved.

## Out of scope (Deferred)

- Crop/rotate/editing beyond compression.
- Videos, PDFs, or non-image attachments.
- Album grouping across orders.
- Mobile/tablet layout changes — `responsive` (R2).

## Open questions (recommended defaults)

1. **Storage:** keep files on `orders.photos` + add `order_photos` metadata
   rows (recommended — additive, no re-upload) vs move storage into
   `order_photos`?
2. **Compression threshold:** 1.5 MB / 1600 px / JPEG 0.85 (recommended) or a
   different setting?
3. **Delete confirm:** single click delete in drawer (recommended — the
   destructive control already exists) vs confirm dialog?
4. **Lightbox scope:** that order's photos only (recommended) vs all photos in
   the consignment?
