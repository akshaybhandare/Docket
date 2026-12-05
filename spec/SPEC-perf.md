# Spec: Perf Hardening (Slice 2, R2) — V1

Status: **proposed** (awaiting Human review)
Module id: `perf` · Capability map: `spec/capability-map.md` (approved)
Builds on: R1 + R2 Search + Responsive + PWA (`14ae939`) · Product: **Docket**

## Objective

Make Docket stay fast as the workshop's data grows: enforce the approved-map
perf items — **summary-only board**, **lazy chunks**, **archive/search
pagination + virtualization**, **scoped realtime**, **optimistic writes** —
with **measurable budgets** verified once and re-checkable. This is the final
R2 module; after sign-off, R2 closes.

### User stories

1. As the owner with 300 archived consignments, the Archive screen loads the
   first page fast and older pages only when I scroll/click "Load more".
2. As the owner, opening a consignment still feels instant because the board
   never fetched full details in the first place.
3. As the owner, the app keeps getting updates (lazy chunks) without a
   growing initial download.
4. As the owner (if realtime is approved), a second device's status change
   appears on my board without me reloading — via one scoped subscription.

## Current behaviour (audited state)

- **Summary-only board:** already true — board loads consignment summaries;
  full detail (orders/photos/captions) is a single lazy fetch on drawer open
  (`getConsignmentDetail`).
- **Optimistic writes:** already true everywhere (status drag/arrows, edit
  batch, photos, captions, archive/restore) with rollback + toasts.
- **Archive:** `listArchivedConsignments` fetches **all** archived
  consignments with their orders in one go — unbounded as data grows.
- **Search:** client-side over loaded data — bounded by what's loaded
  (archive fetch included).
- **Chunks:** single bundle (~2245 modules; initial JS/CSS unsplit) — drawer,
  modals, palette, lightbox, archive screen all in the initial load.
- **Realtime:** **not implemented** — the board refreshes on mount and after
  actions; no PocketBase subscriptions exist. ("Scoped realtime" is in the
  approved map but was never built; see open question 1.)

## New behaviour

### 1. Budgets (measured, enforced in CI)

| Budget | Target | Enforcement |
|---|---|---|
| Initial JS (gzip) | ≤ **250 KB** | `npm run build` + size check script; CI gate |
| Initial CSS (gzip) | ≤ **40 KB** | same |
| Largest lazy chunk (gzip) | ≤ **150 KB** | same |
| Board interactive (local, cached shell) | < **1.5 s** to first paint of rows | manual/Lighthouse-class check at W3-style verification, not CI |
| Drawer open (cached detail) | < **150 ms** perceived (optimistic) | already optimistic; verify |

- `scripts/check-bundles.mjs`: parses `dist/` assets, gzips, compares against
  budgets, exits non-zero on regression; wired into `npm run build` chain (or
  a `npm run check:budgets` invoked by CI + gates).
- If a budget proves unrealistic after measuring current reality, the budget
  is adjusted **once, on the board with numbers**, not silently.

### 2. Lazy chunks

- `React.lazy` + `Suspense` (skeleton-free, no layout shift — components keep
  their rendered size): `DetailDrawer` (+ `PhotoLightbox` + `OrderEditRow`
  tree), `CreateModal`/`AttachOrderModal`/`OrderModal`, `ArchiveScreen`,
  `SearchPalette`.
- The drawer/modals open only via user action — lazy loading must not delay
  open perceptibly; preload-on-hover/first-idle is acceptable (keep simple).
- Budget accounting after split: initial chunk shrinks; lazy chunks each stay
  under budget.

### 3. Archive + search pagination

- `listArchivedConsignments` gains paging (PocketBase `page`/`perPage`, page
  size **50**) + a total count; Archive screen shows the first page and a
  **Load more** control (append; filters still client-side over loaded pages).
- Search palette caps stay as-is; the palette searches whatever is loaded
  (active + loaded archive pages) — deep-linking an archived result that
  isn't on a loaded page is resolved by fetching that page (id-keyed) on
  demand.
- Virtualization: **deferred** unless the Load-more UI proves janky at ≥500
  rows (open question 3). Rationale: pagination alone keeps the DOM bounded;
  virtualization adds complexity for a list that pages.

### 4. Scoped realtime (open question 1 — recommended: build it)

- One `pb.collection('consignments').subscribe` **per active view only**:
  active board subscribes while the board view is mounted; Archive view
  subscribes while mounted; unsubscribes on view change/unmount. **No global
  forever-subscription.**
- Handler applies only create/update/delete of consignments (orders via
  parent refresh or order-subscription only while a drawer is open — scoped
  the same way).
- Optimistic writes stay the source of truth for own actions; realtime events
  from other devices reconcile non-conflicting fields (skip echo of own
  optimistic ids to avoid flicker).
- Reconnect: PocketBase SDK auto-reconnects; on reconnect do one board
  refresh.
- If the Human declines realtime, this section is dropped and the module
  ships without it (manual refresh remains).

### 5. Already-done items (verify + record)

- Summary-only board, optimistic writes: verified and recorded as-is in the
  final evidence — no code change.

## Commands

```
Dev:       npm run dev
Build:     npm run build && npm run check:budgets
Lint:      npm run lint
Test:      npm test
```

## Project structure

```
scripts/check-bundles.mjs            → budget gate
src/lib/api.js                       → archived pagination + page-aware helpers
src/components/ArchiveScreen.jsx     → Load more + (deferred virtualization)
src/components/SearchPalette.jsx     → page-aware deep-link resolution (if needed)
src/App.jsx                          → lazy imports + Suspense; scoped realtime wiring
src/lib/realtime.js                  → subscribe/unsubscribe helpers + tests
```

## Code style

- No new dependencies (PocketBase SDK already does realtime + pagination).
- All changes behind existing behaviors; no UX regressions; tokens only.

## Testing strategy

- **Unit:** budget script math (fixture dist/), pagination helpers (page
  math, id-keyed resolve), realtime subscribe/unsubscribe scoping.
- **Component:** ArchiveScreen Load more appends + filters still work; lazy
  components still render/mount under Suspense with no layout shift.
- **App:** realtime events update board (other-device simulation via direct
  PB REST mutation in tests/fixtures-safe path); own-action echo suppression.
- **Gates + budgets:** `npm test && npm run lint && npm run build &&
  npm run check:budgets`.
- **Runtime evidence (reviewer):** bundle report, archive paging with ≥60
  archived records, realtime two-client simulation, pixel-diff/axe unchanged.

## Boundaries

- **Always:** budgets in CI; pagination before virtualization; scoped (view-
  bound) subscriptions only; optimistic writes preserved.
- **Ask first:** virtualization if pagination suffices; budget changes;
  realtime for orders while drawer open (if noisy).
- **Never:** cache `/api/*` (PWA rule intact); subscribe globally;
  regress desktop pixels; commit `pb_data/` or secrets.

## Success criteria

1. `npm run check:budgets` passes and is wired into CI/gates; budgets
   documented in the spec + README.
2. Initial JS/CSS shrinks vs today's single bundle; lazy chunks each ≤150 KB
   gzip; no layout shift on first open of lazy pieces.
3. Archive screen pages at 50 with Load more; filters work over loaded pages;
   no unbounded single fetch remains.
4. Search deep-links still resolve archived targets (page-aware fetch).
5. (If realtime approved) a second client's changes appear on the open view
   without reload; subscriptions are scoped to mounted views; own-action echo
   suppressed; reconnect refreshes once.
6. Summary-only board and optimistic writes verified as-is.
7. Pixel-diff at 1440/768/320 = 0 (no visual change); axe 0 both themes.
8. Gates green; dark default preserved.

## Out of scope (Deferred)

- Server-side search index (client-side search stays).
- Virtualization (unless open question 3 says otherwise).
- Image CDN/transform service (PocketBase thumbs already used).
- Service-worker cache tuning (PWA module owns it).

## Open questions (recommended defaults)

1. **Realtime:** **build scoped realtime now** (map-listed; the only new
   behavior — recommended) vs ship perf without it and defer realtime to a
   future module?
2. **Archive page size:** **50** with Load more (recommended) vs 25/100?
3. **Virtualization:** **defer** (pagination suffices; revisit only if
   jank at ≥500 rows — recommended) vs build it now?
4. **Initial JS budget:** **250 KB gzip** initial / 150 KB per lazy chunk
   (recommended; measure first, adjust once with numbers if reality differs)
   vs different numbers?
