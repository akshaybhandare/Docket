# Capability Map: Slice 2 — Workshop OS

Status: **proposed** (awaiting Human approval)
Source: `requirement.md` "Requirements Update" · builds on `spec/SPEC-active-board.md` (Slice 1, shipped at `f3fae1d`)

Slice 2 turns the working active board into the full workshop tool: archive
lifecycle, editing, measurements, media, global search, mobile/tablet, PWA, and
the performance work needed to keep it fast as the archive grows. The
requirement bundles several independently testable capabilities, so this map is
gate 0 — **no module spec is written until the boundaries/build order are
approved.**

## Modules

| Module id | Responsibility | Depends on |
|---|---|---|
| `lifecycle` | Schema: `phone` on consignments, `archived`, `ready_at`, `delivered_at`. Auto-set `ready_at` when all garments are finished; promote Ready; **Mark Delivered / Archive with Undo**; 30-day auto-archive check; Archive screen (browse, date/customer/text search, restore, edit). | — (Slice 1) |
| `editing` | Edit a consignment (customer, phone, batch deadline, add/remove/reorder orders, archive/restore state) and an order (title, status, per-order deadline, stitching notes). Optimistic saves with rollback. | `lifecycle` |
| `measurements` | Measurement model + drawer entry/edit for garment measurements and per-order overrides; values available to editing and search. | `lifecycle`, `editing` |
| `media` | Photo lifecycle: camera / gallery / file / clipboard-paste uploads, delete, caption/description editing, full-screen lightbox, client-side compression + thumbnail-ready originals, lazy image loading. | `editing` |
| `search` | Persistent header search + **⌘K / Ctrl+K**; searches customer name/phone, consignment id, garment title, notes, measurements, active **and** archived. Grouped results (Customer / Consignment / Garment), match highlighting, deep-link to the drawer; 150–250ms debounce; paginated results. | `lifecycle`, `editing`, `measurements` |
| `responsive` | Tablet/mobile layouts: touch-friendly floor cards, full-screen drawer, responsive breakpoints at 320/768/1024/1440, no desktop regression. | `editing`, `media`, `search` |
| `pwa` | Installable manifest, service worker + cached app shell, offline/update states, install affordance. Data stays network-first (LAN PocketBase). | `responsive` |
| `perf` | Cross-cutting budgets enforced from day one, verified last: summary-only board query, lazy-loaded drawer/lightbox/archive/search chunks, thumbnails never full-res on the board, archive/search pagination + virtualization, scoped realtime subscriptions, optimistic edits/archive/restore. | all |

## Build order

```
lifecycle ──► editing ──┬─► measurements ──┐
                        └─► media ──────────┤
                                             ├─► search ──► responsive ──► pwa
                                             └────────────► (search feeds responsive)
                                                                              │
                                                            perf hardening ───┘
```

- **Sequential spine:** `lifecycle` → `editing` → `search` → `responsive` → `pwa` → `perf`.
- **Parallel after `editing`:** `measurements` and `media` (different files/collections; both must land before `search`/`responsive` are final).
- **Checkpoints:** (1) lifecycle + archive screen; (2) editing + measurements + media; (3) search; (4) responsive + PWA; (5) perf sign-off.
- `perf` budgets are acceptance criteria inside **every** module, not just the final pass.

## Assumptions (correct now or they will be built)

1. Slice 2 starts from the approved Slice 1 (`f3fae1d`); no rewrite of the board/theme.
2. No auth (LAN/Tailscale trusted), matching Slice 1. Auth stays deferred.
3. PocketBase migrations are **additive**; existing records get safe defaults (`archived=false`, null timestamps, empty phone/measurements).
4. `phone` is added to `consignments` (the requirement's search needs it).
5. Measurements are per-order structured values with consignment defaults (details in the `measurements` spec).
6. Photo captions need per-file metadata; PocketBase file fields alone cannot hold it (storage shape decided in the `media` spec).
7. Auto-archive runs on board load **and** via a scheduled PocketBase hook/endpoint; it must be idempotent.
8. Search runs server-side where PocketBase supports it and falls back to indexed local filtering for note/measurement text; results are paginated/virtualized.
9. PWA caches the app shell only; live data remains network-first (no offline write queue in this slice).
10. UI work continues under the established Teenage-Engineering catalogue design source and WCAG 2.2 AA; dark remains the default.

## Proposed success criteria (Slice 2)

1. Search active and archived customers, consignments, and garments from the header (⌘K/Ctrl+K), with grouped, highlighted, deep-linking results.
2. Edit consignments and garment orders in place — no delete-and-recreate — including reorder and archive/restore.
3. Add/remove/edit image descriptions; upload from camera/gallery/file/clipboard; full-screen lightbox.
4. Board shows summaries only; full details/measurements/images load on drawer open.
5. Fully finished consignments auto-archive after 30 days; Mark Delivered / Archive is undoable.
6. Archive screen supports browse, date/customer/text search, restore, and edit.
7. The full workflow is comfortable on phone/tablet (floor cards, full-screen drawer) and installable as a PWA.
8. Board interactions stay fast with a growing archive: paginated/virtualized lists, debounced search, thumbnails, scoped realtime, optimistic writes.

## Out of scope (Slice 2)

- Authentication / multi-user accounts (deferred; LAN-trusted).
- Offline write queue / conflict resolution beyond optimistic rollback.
- Full image editor (crop/rotate) beyond compression + captions.
- Reporting/analytics, invoicing, notifications.
- Seed/demo data (never).

## Open questions (need a decision before module specs)

1. **Measurements model:** fixed garment fields (bust, waist, hip, length, shoulder, sleeve) plus free-form notes, or fully free-form key/value pairs? Fixed fields make search/edit faster; free-form is flexible.
2. **Photo metadata:** add an `order_photos` collection (filename, caption, order relation, sort) — recommended — or store a JSON caption map on `orders`?
3. **Auto-archive trigger:** client check on load + a PocketBase scheduled hook, or client-only (simpler, but archive only advances when someone opens the app)? Requirement says "background", so scheduled hook is proposed.
4. **Slice 2 breadth:** build all seven modules before sign-off, or ship in two releases — R1 `lifecycle + editing + measurements + media`, R2 `search + responsive + PWA + perf`? Requirement calls all eight updated MVP criteria "initial release".
5. **PWA targets:** iOS Safari + Android Chrome only, or also desktop install (Chrome/Edge)?
