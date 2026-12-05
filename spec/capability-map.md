# Capability Map: Slice 2 — Workshop OS

Status: **approved** (Human decisions recorded 2026-12-05)
Source: `requirement.md` "Requirements Update" (superseded where noted below) ·
builds on `spec/SPEC-active-board.md` (Slice 1, shipped at `f3fae1d`)

Slice 2 turns the active board into the full workshop tool: persistent customer
profiles, manual archive lifecycle, editing, measurements, media, global search,
mobile/tablet, PWA, and the performance work needed as the archive grows.

## Human decisions (2026-12-05) — supersede the requirement text

1. **No auto-archive.** Remove the 30-day background rule. Archive is an explicit
   action available once a consignment is **Ready for Pickup** (all garments
   finished / delivered). A **Restore to active** action brings an archived
   consignment back to the active board ("back to in progress"). Undo is
   available after archiving. `delivered_at` is not required — archive is the
   delivered marker; record `archived_at`.
2. **A consignment is one person's order.** Add a **`customers`** entity.
   - **Persistent profile section:** notes + measurements remembered for that
     person; auto-populated whenever a new consignment is created for the same
     person.
   - **Consignment-specific section:** notes + measurements for that consignment
     only, never written back to the profile unless explicitly saved.
   - Measurements are flexible labelled entries (`label`, `value`, `unit`) plus
     notes — covers standard garment fields and free-form extras.
3. **Photo metadata** uses a dedicated `order_photos` collection (filename,
   caption, order relation, sort) rather than a JSON map on `orders`.
4. **Two releases** under the Slice 2 umbrella:
   - **R1 — Workshop essentials:** `customers`, `lifecycle`, `editing`,
     `measurements`, `media`.
   - **R2 — Find & field:** `search`, `responsive`, `pwa`, `perf` hardening.
   Each release ends with its own sign-off.
5. **PWA targets:** iOS Safari, Android Chrome, and desktop Chrome/Edge.

## Modules

| Module id | Responsibility | Depends on | Release |
|---|---|---|---|
| `customers` | Customer directory: name, phone, persistent notes, persistent measurements; identity matching (phone, then normalized name); auto-fill into new consignments. | — | R1 |
| `lifecycle` | `archived` + `archived_at` + `ready_at`; auto-ready when all finished; **Archive** (only when ready) + **Restore to active** + Undo; Archive screen (browse, date/customer/text search, restore, edit). No timer. | — | R1 |
| `editing` | Edit consignment (customer/phone, batch deadline, add/remove/reorder orders, archive/restore) and order (title, status, per-order deadline, stitching notes); optimistic saves with rollback. Consignment-specific notes live here. | `customers`, `lifecycle` | R1 |
| `measurements` | Measurement model + drawer UI at three scopes: customer-persistent, consignment-specific, per-order override; values searchable in R2. | `customers`, `editing` | R1 |
| `media` | Camera / gallery / file / clipboard uploads, delete, caption/description editing, full-screen lightbox, compression + thumbnail-ready originals, lazy images. | `editing` | R1 |
| `search` | Header search + **⌘K / Ctrl+K**; customer name/phone, id, garment title, notes, measurements, active + archived; grouped results, highlight, deep-link; 150–250ms debounce; paginated. | `customers`, `lifecycle`, `editing`, `measurements` | R2 |
| `responsive` | Phone/tablet floor cards, full-screen drawer, touch controls, 320/768/1024/1440; no desktop regression. | `editing`, `media`, `search` | R2 |
| `pwa` | Installable manifest, service worker + app-shell cache, offline/update states, install affordance. Data network-first. | `responsive` | R2 |
| `perf` | Budgets enforced from day one and verified last: summary-only board, lazy chunks, archive/search pagination + virtualization, scoped realtime, optimistic writes. | all | R2 |

## Build order

```
customers ──┬─────────────────────────────┐
            ├─► editing ──┬─► measurements ┤
lifecycle ──┘             └─► media ───────┘
                                             └─► [R1 checkpoint]

search ──► responsive ──► pwa ──► perf ──► [R2 checkpoint]
```

- **R1:** `customers` and `lifecycle` can run in parallel (different collections),
  then `editing`, then `measurements` ∥ `media`.
- **R2:** `search` → `responsive` → `pwa` → `perf` hardening.
- `perf` budgets are acceptance criteria inside **every** module, not just the
  final pass.
- First module spec: **`customers`** (`spec/SPEC-customers.md`).

## Assumptions

1. Slice 2 starts from approved Slice 1 (`f3fae1d`); no rewrite of the board/theme.
2. No auth (LAN/Tailscale trusted), matching Slice 1. Auth stays deferred.
3. PocketBase migrations are **additive**; existing records get safe defaults
   (`archived=false`, null timestamps). Existing consignments are backfilled to
   customer records by name.
4. Consignments link to a customer; the display name remains on the consignment
   for resilience and board queries.
5. A consignment snapshots the profile notes/measurements at creation; later
   profile edits affect future consignments only, unless the user explicitly
   applies them to an existing consignment.
6. Archive is available only when `isReady` (all orders finished). Restore keeps
   order statuses unchanged; a restored ready consignment shows Ready again.
7. PWA caches the app shell only; live data stays network-first (no offline
   write queue in this slice).
8. UI continues under `teenage-engineering-design.md` and WCAG 2.2 AA; dark stays
   the default.

## Success criteria (Slice 2)

1. Search active and archived customers, consignments, and garments from the
   header (⌘K/Ctrl+K), grouped, highlighted, deep-linking.
2. Edit consignments and orders in place — no recreate — including reorder,
   archive, and restore.
3. Add/remove/edit image descriptions; upload from camera/gallery/file/clipboard;
   full-screen lightbox.
4. Board shows summaries only; full details, measurements, and images load on
   drawer open.
5. Archive is manual and only offered when ready; Restore returns the consignment
   to the active board; Undo after archiving.
6. Archive screen supports browse, date/customer/text search, restore, and edit.
7. Full workflow comfortable on phone/tablet (floor cards, full-screen drawer)
   and installable as a PWA.
8. Board stays fast with a growing archive (pagination/virtualization, debounce,
   thumbnails, scoped realtime, optimistic writes).

## Out of scope (Slice 2)

- Authentication / multi-user accounts.
- Automatic/time-based archiving (explicitly removed by Human).
- Offline write queue / conflict resolution beyond optimistic rollback.
- Full image editor (crop/rotate) beyond compression + captions.
- Reporting/analytics, invoicing, notifications.
- Seed/demo data (never).

## Open questions

None blocking. Archive/restore semantics are recorded above; the `lifecycle` spec
will confirm button placement and Undo behaviour in review.
