# Implementation Plan: Active Board (Slice 1)

Source spec: `spec/SPEC-active-board.md` (V1, approved)

## Overview

Build the desktop active board for StitchTracker: restore the React+Vite+PocketBase scaffold, stand up PocketBase collections, port the reference HTML's design system into Tailwind, then deliver creation → board → drag-status → photo → drawer as vertical slices. The `frontend-design` skill gates every UI/UX decision; the reference HTML is the visual source of truth.

## Architecture Decisions

- **Restore scaffold from git `HEAD`** (`f6457f3`) rather than scaffolding fresh — history already has pocketbase client + app shell.
- **Tailwind as PostCSS tool**, tokens ported verbatim from the HTML's `tailwind.config` (obsidian/charcoal/elevated/ivory/stone/slateMuted/terracotta/sage/crimson + editorial/sans/mono fonts). No CDN.
- **Native HTML5 drag-and-drop** — matches the reference implementation; no DnD library.
- **Business logic in `src/lib/`** (status, stats, sort, dates) as pure functions with unit tests; components only render.
- **Optimistic status updates** — UI mutates first, PocketBase persists in background, reconcile on failure with toast.
- **Photos as PocketBase file attachments on `orders`**; board thumbnails via PocketBase `_thumb` URLs; compression deferred per spec.
- **No auth, no seed data** for V1.

## Resolved Open Questions (from spec — corrections welcome)

1. **Drawer photos:** enlarged inline preview in V1; lightbox deferred (spec Out of Scope).
2. **Attach-order UX:** single modal with optional consignment picker (fewer clicks).
3. **PocketBase:** included here — download binary + initial collections migration as Task 2.

## Task List

### Phase 1: Foundation

- [ ] Task 1: Restore scaffold + toolchain
  - Description: `git checkout HEAD -- .` for deleted scaffold files, add tailwindcss/postcss/autobse, vitest, @testing-library/react, eslint scripts; wire `npm run lint` / `npm test`.
  - Acceptance:
    - [ ] `npm run dev`, `npm run build`, `npm test`, `npm run lint` all run (tests may be trivial placeholder)
    - [ ] `.env.example` honored; no secrets committed
  - Verify: all four commands exit 0
  - Dependencies: None
  - Files: `package.json`, `vite.config.js`, `tailwind.config.js`, `postcss.config.js`, `src/index.css`, `src/main.jsx`
  - Scope: M

- [ ] Task 2: PocketBase standing + collections
  - Description: Download PocketBase binary (gitignored, `./pocketbase serve`), create `consignments` (customer, deadline, archived bool) and `orders` (title, note, status, deadline, consignment relation, photos files) via migration/CLI; document startup in README.
  - Acceptance:
    - [ ] PocketBase serves locally; both collections exist with correct fields
    - [ ] `pb_data/` and binary are gitignored
    - [ ] SDK client (`src/pocketbase.js`) connects using `VITE_POCKETBASE_URL`
  - Verify: manual — create a record via PB admin, read it from a node script
  - Dependencies: Task 1
  - Files: `pb_migrations/` (or setup script), `.gitignore`, `README.md`, `src/pocketbase.js`
  - Scope: M

- [ ] Task 3: Design system port
  - Description: Port HTML tokens, fonts (Google Fonts link), ambient background, hairline/stitch utilities, custom scrollbars, motion curves into Tailwind + base CSS. Apply `frontend-design` skill while doing it.
  - Acceptance:
    - [ ] All HTML color/font tokens available as Tailwind utilities
    - [ ] Base layer matches HTML: body bg/color, scrollbars, atelier ambient bg
    - [ ] Side-by-side with HTML shows identical token rendering
  - Verify: visual side-by-side; `npm run build` passes
  - Dependencies: Task 1
  - Files: `tailwind.config.js`, `src/index.css`, `index.html`
  - Scope: S

### Checkpoint: Foundation
- [ ] All four commands pass; app shell renders with correct dark atelier styling against HTML

### Phase 2: Board Core

- [ ] Task 4: Domain libs + tests
  - Description: `src/lib/status.js` (constants, transitions), `src/lib/dates.js` (countdown/overdue/due-soon, ported from HTML), `src/lib/stats.js` (per-consignment stats, ready detection), sort/filter logic. Unit tests first (TDD).
  - Acceptance:
    - [ ] Stats: ready = all FINISHED; overdue/due-soon match HTML rules
    - [ ] Sort: overdue first, ready last (HTML parity)
    - [ ] Filters: all/due_soon/overdue/ready behave per HTML
    - [ ] Full unit coverage of these libs
  - Verify: `npm test`
  - Dependencies: Task 3
  - Files: `src/lib/status.js`, `src/lib/dates.js`, `src/lib/stats.js`, `src/lib/*.test.js`
  - Scope: M

- [ ] Task 5: Board UI (fixture data)
  - Description: `Board.jsx`, `ConsignmentRow.jsx`, `OrderCard.jsx`, `EmptyState.jsx`, stats header + filter pills + collapse — rendered from fixtures, full HTML parity, drag wiring stubbed.
  - Acceptance:
    - [ ] Rows/cards/lane counts/progress bars/countdown badges/ready glow+CTA match HTML side-by-side
    - [ ] Filters and collapse work client-side
    - [ ] Empty state shows workshop-voice copy with working create affordance
  - Verify: visual side-by-side; component tests for filters/collapse/stats rendering
  - Dependencies: Task 4
  - Files: `src/components/Board.jsx`, `ConsignmentRow.jsx`, `OrderCard.jsx`, `EmptyState.jsx`, tests
  - Scope: L (split if needed: 5a header/filters/row, 5b cards/empty)

- [ ] Task 6: Live data + optimistic drag
  - Description: `src/lib/api.js` list/create/update; board loads active consignments+order summaries from PocketBase; native DnD between lanes updates UI instantly, persists in background, recomputes stats, toast on ready; error reverts + toast.
  - Acceptance:
    - [ ] Board renders real PB data (active only)
    - [ ] Drag status: zero perceived latency, persists across reload
    - [ ] Ready transition fires toast; failure reverts optimistically-applied change
  - Verify: manual drag + reload; component test for drop handler wiring
  - Dependencies: Tasks 2, 5
  - Files: `src/lib/api.js`, `src/components/ConsignmentRow.jsx`, `OrderCard.jsx`, `App.jsx`, `Toast.jsx`
  - Scope: M

### Checkpoint: Board Core
- [ ] End-to-end: PB data → board → drag → persists → stats/toast update; tests + build pass; review with human

### Phase 3: Creation

- [ ] Task 7: Create Consignment modal
  - Description: Port HTML modal (customer, deadline, dynamic order rows with title/notes/per-order deadline, deadline warning, validation); persists consignment + orders via api.js; board refreshes.
  - Acceptance:
    - [ ] Modal matches HTML behavior including deadline warning rule
    - [ ] Valid submit creates consignment with N orders in PB; appears on board
    - [ ] Validation prevents empty customer/deadline/orders
  - Verify: manual create flow; component tests for validation/warning
  - Dependencies: Task 6
  - Files: `src/components/CreateModal.jsx`, `src/lib/api.js`, tests
  - Scope: M

- [ ] Task 8: Standalone order + attach modal
  - Description: Minimal `AttachOrderModal` (designed under `frontend-design` skill): create order with optional consignment picker; unassigned orders reachable for attach from row; attach action moves order into consignment.
  - Acceptance:
    - [ ] Order can be created standalone and later attached to a consignment
    - [ ] Attached order shows in that consignment's row with correct lane
    - [ ] UI follows design tokens; no generic form look
  - Verify: manual flow; test attach state transition
  - Dependencies: Task 7
  - Files: `src/components/AttachOrderModal.jsx`, `src/lib/api.js`, tests
  - Scope: M

- [ ] Task 9: Photo upload + thumbnails
  - Description: `DropZone.jsx` (drag-drop + file picker fallback) in creation modal and drawer; upload to PB `orders.photos`; board card shows primary thumb via `_thumb` URL + photo count indicator; lazy thumb load.
  - Acceptance:
    - [ ] Drop photos on an order during creation and in drawer; they persist
    - [ ] Board card shows small primary thumbnail + photo count (HTML parity)
    - [ ] Multiple files accepted; failure surfaces toast
  - Verify: manual upload/reload; test drop-zone file handling
  - Dependencies: Tasks 7, 8
  - Files: `src/components/DropZone.jsx`, `OrderCard.jsx`, `CreateModal.jsx`, `api.js`, tests
  - Scope: M

### Checkpoint: Creation
- [ ] Full create path works with photos; tests + build pass; review with human

### Phase 4: Drawer + Polish

- [ ] Task 10: Detail drawer
  - Description: `DetailDrawer.jsx` — click row opens right-side drawer; loads full detail lazily on open (orders, statuses, notes, photos); enlarged inline photo preview; close via button/Escape/backdrop.
  - Acceptance:
    - [ ] Drawer opens with full data only on open (single fetch on open, not board load)
    - [ ] Shows all orders with title/status/notes/photos
    - [ ] Photo click → enlarged preview; close paths all work
  - Verify: manual; test lazy-load trigger and render from fixture
  - Dependencies: Task 9
  - Files: `src/components/DetailDrawer.jsx`, `api.js`, tests
  - Scope: M

- [ ] Task 11: Craft pass (frontend-design skill)
  - Description: Invoke `frontend-design` skill; review focus rings, hover states, transitions (180ms curve), toasts, empty states, motion reduced-motion respect, keyboard paths; fix deviations.
  - Acceptance:
    - [ ] Skill self-critique performed and findings applied or explicitly deferred
    - [ ] Keyboard: tab through board, Escape closes modal/drawer, focus visible on dark bg
    - [ ] No layout shift on load; drags feel physical
  - Verify: manual keyboard walk; side-by-side HTML review
  - Dependencies: Task 10
  - Files: components + `src/index.css` as needed
  - Scope: S

- [ ] Task 12: Final verification
  - Description: Run full success-criteria checklist from spec; all tests, lint, build green; document PB startup in README.
  - Acceptance:
    - [ ] All 10 spec success criteria checked off
    - [ ] `npm test`, `npm run lint`, `npm run build` pass
    - [ ] Human review completed
  - Verify: checklist walkthrough with human
  - Dependencies: Task 11
  - Files: `README.md`, fixes as needed
  - Scope: S

### Checkpoint: Complete
- [ ] Spec success criteria met; ready for slice 2 planning

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| PocketBase file upload/thumb URL details differ from assumptions | Med | Verify thumb URL shape in Task 2/9 with a real upload early |
| HTML parity drift (spacing/motion hard to match exactly) | Med | Side-by-side check every UI task; tokens only, no ad-hoc values |
| Restore-from-git conflicts with current working tree (AGENTS.md, spec untracked) | Low | Checkout only deleted tracked paths; never touch untracked files |
| DnD + React re-render loses drag state | Med | Keep dragged ref outside React state; mirror HTML's DOM approach if needed |
| Standalone-order UX has no design reference | Low | Keep minimal; apply frontend-design skill; one modal with picker |

## Parallelization Opportunities

- Tasks 4 (libs/tests) ∥ Task 5 scaffold components with fixtures — after Task 3
- Task 8 can proceed once Task 7's api.js create path exists
- Task 11 polish can absorb findings from any earlier phase

## Open Questions

- None blocking. Spec open questions resolved above with guesses — flag any disagreement before Phase 3.

---

# Implementation Plan: Slice 2 — R1 Customers

Source spec: `spec/SPEC-customers.md` (V1, approved) · Map: `spec/capability-map.md`

## Overview

Introduce first-class customers and two free-text sections on every consignment:
a persistent **customer profile** (auto-populated for repeat customers) and
**this consignment** (specific, never written back unless opted in). No
measurement form — both sections are free-form text. Additive PocketBase
migration; no archive/search/mobile work in this module.

## Architecture Decisions

- **Keep `consignments.customer` text; add `customerRecord` relation.** PocketBase
  fields are unique per collection, and the old `customer` text is live data.
  A relation named `customerRecord` avoids a rename/backfill hazard. The text
  stays as the denormalized display name and board/search source.
- **One free-text block per section.** `customers.profileText`,
  `consignments.profileText` (snapshot), `consignments.consignmentText`. No
  label/value/unit rows, no measurement grid.
- **Snapshot at creation.** A new consignment copies the matched customer's
  `profileText` into `consignments.profileText`. Later profile edits affect future
  consignments only; an explicit **Apply to this consignment** copies current
  values into an existing row.
- **Identity keys are pure functions.** `phoneKey` (digits) and `nameKey`
  (lowercase, collapsed spaces) are computed in `src/lib/customers.js` and stored
  for indexed matching. Name match only after phone; ambiguity prompts.
- **Opt-in write-back.** The `Remember for <name>` control is the only path that
  writes profile text; consignment saves never touch the customer.
- **Additive migration + backfill.** Group existing consignments by `nameKey`,
  create customers, set `customerRecord`; no destructive schema changes.

## Task List

### Phase 1: Data foundation

- [ ] Task C1: Additive schema + backfill migration
  - Description: create `customers` (name, phone, phoneKey, nameKey, profileText,
    timestamps) and add `customerRecord` relation + `profileText` + `consignmentText`
    to `consignments`; backfill customers from existing `customer` text and link rows.
  - Acceptance:
    - [ ] `./pocketbase migrate up` applies on a fresh and an existing DB
    - [ ] Existing consignments are linked; `customer` text preserved; no data loss
    - [ ] Keys indexed; empty profile text for backfilled customers
  - Verify: temp PB dir with legacy records → migrate → read back links/keys
  - Dependencies: None
  - Files: `pb_migrations/` (new migration), `scripts/` (one-off verification)
  - Scope: M

- [ ] Task C2: Customer identity + snapshot lib (TDD)
  - Description: `normalizePhone`, `normalizeName`, `keysFor`, `matchCustomer`,
    `snapshotProfile` pure helpers.
  - Acceptance:
    - [ ] Phone match precedes name; name key trims/lowercases/collapses spaces
    - [ ] Ambiguous results returned as a list, never silently merged
    - [ ] Snapshot copies text verbatim
  - Verify: `npm test` focused + full suite
  - Dependencies: None
  - Files: `src/lib/customers.js`, `src/lib/customers.test.js`
  - Scope: S

- [ ] Task C3: Customer API helpers
  - Description: `findCustomer`, `createCustomer`, `updateCustomerProfile`,
    `applyProfileToConsignment`; extend `createConsignment` to accept the customer
    link + both text blocks; preserve existing callers.
  - Acceptance:
    - [ ] Customer create/update works against PocketBase; fixtures/dev mode safe
    - [ ] Consignment create writes `customerRecord`, `profileText`,
      `consignmentText`
    - [ ] Existing Slice 1 creation path still passes its tests
  - Verify: `npm test` (api tests + App creation tests)
  - Dependencies: C1, C2
  - Files: `src/lib/api.js`, `src/lib/api.test.js`
  - Scope: S

### Checkpoint: Data foundation
- [ ] Migration verified on legacy data; libs + API tests green; app still builds

### Phase 2: Create flow

- [ ] Task C4: Create-modal typeahead + two free-text sections
  - Description: customer typeahead by name/phone; match/ambiguous picker;
    auto-fill `CUSTOMER PROFILE · REMEMBERED`; `THIS CONSIGNMENT` free text;
    `Remember for <name>` toggle; create/link customer on submit.
  - Acceptance:
    - [ ] Returning customer auto-fills profile text
    - [ ] New customer creates a profile; both sections save correctly
    - [ ] Consignment text never writes to the profile; Remember off leaves it unchanged
    - [ ] Ambiguous name prompts a picker
  - Verify: component tests + manual repeat-customer create; axe both themes
  - Dependencies: C2, C3
  - Files: `src/components/CreateModal.jsx`, `src/components/CustomerSections.jsx`, tests
  - Scope: M

### Checkpoint: Create flow
- [ ] Repeat-customer auto-fill works end-to-end; tests + build green; Human eyeball

### Phase 3: Drawer + verification

- [ ] Task C5: Drawer two sections + profile edit/apply
  - Description: render the same two labelled sections in the drawer; profile
    read-only until **Edit profile**; save profile; **Apply to this consignment**.
  - Acceptance:
    - [ ] Both sections render with correct text; profile edits future-only
    - [ ] Apply copies current profile text into this consignment on demand
    - [ ] Keyboard accessible; no measurement grid
  - Verify: component tests; manual edit/apply; axe both themes
  - Dependencies: C4
  - Files: `src/components/DetailDrawer.jsx`, `src/components/CustomerSections.jsx`, tests
  - Scope: M

- [ ] Task C6: Migration + visual verification pass
  - Description: run the backfill on a temp PocketBase copy of real data; verify
    links; capture both-theme create/drawer screenshots; run axe; full gates.
  - Acceptance:
    - [ ] Zero data loss; every legacy consignment has a `customerRecord`
    - [ ] Axe 0 light + dark (create modal, drawer)
    - [ ] `npm test && npm run lint && npm run build` green
  - Verify: script + screenshots in `review-artifacts/slice2/customers/`
  - Dependencies: C5
  - Files: `scripts/`, `review-artifacts/` (gitignored), docs
  - Scope: S

### Checkpoint: Complete (R1 Customers)
- [ ] Spec success criteria 1–8 met; Human review; ready for `lifecycle`

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| PocketBase relation/backfill semantics differ from assumptions | High | C1 runs on a temp `--dir` first; read-back assertions before touching repo data |
| Field-name collision (`customer` text vs relation) | High | Use `customerRecord`; never rename the live text field |
| Profile text leaks into consignment (or vice versa) | High | Single write path (`Remember` / `Apply`); component tests for both directions |
| Ambiguous name matching merges people | Med | Phone-first, prompt on multiple matches, no auto-merge |
| Snapshot drift confuses users | Med | Label sections; profile edits future-only + explicit Apply |
| Existing creation tests break on API signature change | Med | Backward-compatible params; run full suite at C3 |

## Parallelization

- C1 (migration) ∥ C2 (pure lib) — different files.
- C3 after C1+C2.
- C4 and C5 are sequential (same components); C6 last.
- `lifecycle` can start in parallel after the map once C1 lands (separate fields),
  but keep one writer per schema migration.

## Open Questions

- None blocking. Phone optional; free-text sections; profile edits future-only
  with explicit Apply.

---

# Implementation Plan: Slice 2 — R1 Manual Archive Lifecycle

Source spec: `spec/SPEC-lifecycle.md` (V1, approved) · Map: `spec/capability-map.md`

## Overview

Manual lifecycle: persist `ready_at` when all garments finish, allow **Archive**
only from Ready with an 8s **Undo**, and add an **Archive** screen with
text/date/customer filters and **Restore to active**. No auto-archive.

## Architecture Decisions

- **Persist readiness timestamps** (`ready_at`) instead of deriving only.
  Recompute on every status transition; clear when work moves back.
- **Guard archive in one place** (`canArchive` in `src/lib/lifecycle.js`) and
  enforce again in the API helper; UI only offers the action when ready.
- **Optimistic archive/restore** with rollback and a toast action (Undo).
- **Archive list is a lazy, on-demand view** (header link). Client-side filters
  for V1; pagination/virtualization in `perf` (R2).
- **No timer/background job**; archive is always user-initiated.
- Toast gains an optional action button; no new dependency.

## Task List

### Phase 1: Data foundation

- [ ] Task L1: Additive `ready_at`/`archived_at` migration + backfill
  - Description: add date fields; backfill archived rows and all-finished rows.
  - Acceptance: fresh + legacy DB up/down; no data loss; ready/archived rows get timestamps.
  - Verify: temp PB `--dir` up/down/up with legacy fixtures.
  - Dependencies: None · Files: `pb_migrations/`, `scripts/` · Scope: M

- [ ] Task L2: `src/lib/lifecycle.js` guards/helpers (TDD)
  - Description: `canArchive`, `nextReadyAt`, `archivePatch`, `restorePatch`.
  - Acceptance: not-ready cannot archive; ready timestamp set/clear; restore clears `archived_at`.
  - Verify: `npm test` focused + full.
  - Dependencies: None · Files: `src/lib/lifecycle.js`, test · Scope: S

- [ ] Task L3: Lifecycle API helpers
  - Description: map `readyAt`/`archivedAt`; `setConsignmentReadyAt`, `archiveConsignment`, `restoreConsignment`, `listArchivedConsignments` (with orders).
  - Acceptance: mapping + optimistic-safe helpers; active list unchanged; fixtures safe.
  - Verify: `npm test` (api + existing).
  - Dependencies: L1, L2 · Files: `src/lib/api.js`, `api.test.js` · Scope: S

### Checkpoint: Data foundation
- [ ] Migration verified on temp data; libs/API green; build passes

### Phase 2: Board archive + Undo

- [ ] Task L4: Toast action support
  - Description: optional `actionLabel`/`onAction`; render an accessible button; dismiss on action.
  - Acceptance: action click runs callback and closes toast; existing toasts unchanged.
  - Verify: component test.
  - Dependencies: None · Files: `src/components/Toast.jsx`, test · Scope: S

- [ ] Task L5: Ready-row Archive + Undo + `ready_at`
  - Description: ready CTA gains **Archive**; App archives optimistically, toast Undo (8s) restores; recompute/persist `ready_at` on status changes.
  - Acceptance: Archive only when ready; row leaves board; Undo/restore returns it; ready_at set/clear; failure rolls back.
  - Verify: component/App tests + manual.
  - Dependencies: L2–L4 · Files: `ConsignmentRow.jsx`, `Board.jsx`, `App.jsx`, tests · Scope: M

### Checkpoint: Board archive works
- [ ] Archive + Undo round-trip green; active board excludes archived; tests/build green

### Phase 3: Archive screen + drawer

- [ ] Task L6: Archive screen + header link
  - Description: lazy archived list, text/date/customer filters, Open + Restore; header link with count; empty state.
  - Acceptance: filters work; restore returns to board; archived rows excluded from active KPI/board; keyboard + axe.
  - Verify: component tests + manual; axe both themes.
  - Dependencies: L3, L5 · Files: `ArchiveScreen.jsx`, `App.jsx`, tests · Scope: M/L (split if needed)

- [ ] Task L7: Drawer Archive action
  - Description: show **Archive** in the drawer for an active ready consignment; restore-safe when opened from Archive.
  - Acceptance: action only when ready/not archived; keyboard accessible.
  - Verify: component test.
  - Dependencies: L5 · Files: `DetailDrawer.jsx`, tests · Scope: S

- [ ] Task L8: Migration + visual/a11y verification
  - Description: temp-PB backfill check; both-theme screenshots (ready row, archive screen, toast Undo); axe.
  - Acceptance: no data loss; axe 0; gates green.
  - Verify: script + screenshots `review-artifacts/slice2/lifecycle/`.
  - Dependencies: L6, L7 · Files: scripts/docs · Scope: S

### Checkpoint: Complete (R1 Lifecycle)
- [ ] Spec success criteria 1–7 met; Human review; ready for `editing`

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Archiving a non-ready row by mistake | High | `canArchive` guard in lib + API + UI; tests |
| Ready timestamp drift on rapid drags | Med | Recompute from final stats; clear when not ready |
| Partial archive failure duplicates/loses rows | High | Optimistic snapshot + rollback; archive is a single PATCH |
| Undo after reload is impossible | Med | Undo is session-toast only; Archive screen restore always available |
| Archive screen slow with growth | Med | Lazy load + client filters now; pagination in `perf` |

## Open Questions

- None blocking. Restore keeps statuses; Archive label; 8s Undo.

---

# Implementation Plan: Slice 2 — R1 In-Place Editing

Source spec: `spec/SPEC-editing.md` (V1, **approved 2026-12-05**, all four open
questions accepted with recommended defaults) · Map: `spec/capability-map.md`

## Overview

In-place editing of a consignment from the detail drawer: batch fields
(customer, deadline, consignment notes), per-garment fields
(title/status/deadline/notes), and structural changes (add / detach / reorder
orders). Optimistic saves with snapshot rollback. Archived consignments are
editable too. `orders.position` gives a stable, explicit garment order.

## Architecture Decisions

- **`orders.position` (number, default 0), additive migration + backfill**
  per consignment from `created` order. Every order list (board, drawer,
  archive detail) sorts by `position, created`.
- **Detach, never delete.** Remove sets the order's `consignment` relation to
  empty (it reappears in the unassigned strip). No permanent delete in V1.
- **Customer edit reuses the create-modal matching** (`phoneKey` → `nameKey`):
  match → reassign `customerRecord` + refresh `customer` text + refresh the
  `profileText` snapshot; no match → create customer then link. The persistent
  profile text keeps its own **Edit profile** control.
- **Reorder via Move up / Move down buttons** (keyboard accessible). Positions
  are recomputed locally and persisted in one `reorderOrders` call on save.
- **Optimistic save + rollback:** App holds a pre-edit snapshot; on API failure
  the board/detail revert and an error toast shows. Save is one batch
  (consignment patch + order patches + reorder), best-effort per part.
- **Archived editable:** the Archive screen's drawer can enter edit mode;
  restore stays a separate action.
- Fixtures sessions must behave identically (no PB calls) for tests/dev.

## Task List

### Phase 1: Data foundation

- [ ] Task E1: `orders.position` migration + backfill
  - Description: additive `position` number field on `orders`; backfill per
    consignment from `created` order; verify up/down/up on a temp `--dir`.
  - Acceptance:
    - [ ] `migrate up` on fresh + legacy DB; down removes only `position`
    - [ ] Existing orders get stable positions; lists keep historical order
    - [ ] Repo `pb_data/` untouched during verification
  - Verify: `node scripts/verify-editing-migration.mjs` (temp PB)
  - Dependencies: None
  - Files: `pb_migrations/`, `scripts/verify-editing-migration.mjs`
  - Scope: M

- [ ] Task E2: `src/lib/editing.js` pure helpers (TDD)
  - Description: validation (`validateEdit`: customer, batch deadline, ≥1
    garment title), `assignPositions`, `reorderedPositions`, detach guard.
  - Acceptance:
    - [ ] Validation names the first missing field; detach is a relation clear
    - [ ] Position math stable for add/remove/move with no gaps/dupes
  - Verify: `npm test` focused + full
  - Dependencies: None
  - Files: `src/lib/editing.js`, `src/lib/editing.test.js`
  - Scope: S

- [ ] Task E3: Editing API helpers
  - Description: `updateConsignment`, `updateOrder`, `createOrderForConsignment`
    (appended at end), `removeOrderFromConsignment` (detach),
    `reorderOrders`; map `position`; sort order lists by `position, created`
    in `listActiveConsignments` + `getConsignmentDetail`; fixtures-safe.
  - Acceptance:
    - [ ] Helpers work against PB and fixtures mode
    - [ ] Existing callers/tests stay green
  - Verify: `npm test` (api + App tests)
  - Dependencies: E1, E2
  - Files: `src/lib/api.js`, `src/lib/api.test.js`
  - Scope: M

### Checkpoint: Data foundation
- [ ] Migration verified on temp data; libs/API green; build passes

### Phase 2: Drawer edit mode

- [ ] Task E4: Drawer edit mode — consignment fields
  - Description: header **Edit** action; edit mode turns batch fields into
    inputs (customer typeahead, batch deadline, consignment notes);
    **Save / Cancel**; dirty-confirm on cancel.
  - Acceptance:
    - [ ] Enter/exit edit; validation blocks empty customer/deadline/titles
    - [ ] Customer reassign/create via existing matching; snapshot refreshed
    - [ ] Keyboard accessible; TE catalogue styling; both themes
  - Verify: component tests + manual
  - Dependencies: E3
  - Files: `src/components/DetailDrawer.jsx`, tests
  - Scope: L (split E4a/E4b if needed)

- [ ] Task E5: Order rows — edit/add/detach/reorder
  - Description: per-garment edit row (title, status select, deadline, notes)
    with **Move up / Move down / Remove**; **Add garment** appends; App wiring
    for optimistic save + rollback (board + drawer + archive detail).
  - Acceptance:
    - [ ] Add/detach/reorder persist and reload stable; board matches drawer
    - [ ] Detached order appears in the unassigned strip
    - [ ] Failed save rolls back + error toast; archived consignments editable
  - Verify: component/App tests + manual; axe both themes
  - Dependencies: E4
  - Files: `src/components/DetailDrawer.jsx`, `OrderEditRow.jsx` (or inline),
    `src/App.jsx`, tests
  - Scope: L

### Phase 3: Verification

- [ ] Task E6: Migration + visual/a11y verification
  - Description: temp-PB backfill check; both-theme screenshots (drawer edit
    mode, reordered board, archive edit); axe 0 both themes; full gates.
  - Acceptance:
    - [ ] No data loss; positions backfilled
    - [ ] Axe 0 light + dark (drawer edit, board, archive screen)
    - [ ] `npm test && npm run lint && npm run build` green
  - Verify: script + screenshots `review-artifacts/slice2/editing/`
  - Dependencies: E5
  - Files: scripts/docs
  - Scope: S

### Checkpoint: Complete (R1 Editing)
- [ ] Spec success criteria 1–8 met; Human review; ready for `measurements`

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Position backfill changes board order unexpectedly | High | Backfill from `created`; sort by `position, created`; verify on temp data first |
| Detach loses an order permanently (relation clear misunderstood) | High | Detach = relation clear only; verify PB behavior in E1/E3 tests; unassigned strip visible |
| Customer reassign touches the wrong person | High | Reuse exact create-modal matching (phone-first, ambiguous prompt); no cross-consignment rename |
| Optimistic save partially fails (mixed state) | Med | Snapshot rollback of all parts; single error toast; per-part best-effort documented |
| Edit-mode drawer a11y drift | Med | axe both themes at E6; keyboard tests at E4/E5 |
| E4+E5 large single diff | Med | Split E4a consignment fields / E4b+ order rows if the diff grows |

## Parallelization

- E1 (migration) ∥ E2 (pure lib) — different files.
- E3 after E1+E2; E4 after E3; E5 after E4 (same components).
- E6 last; reviewer verifies after the data foundation (E1–E3) and again at E6.

## Open Questions

- None blocking — spec approved with all four defaults.

---

# Implementation Plan: Slice 2 — R1 Media

Source spec: `spec/SPEC-media.md` (V1, **approved 2026-12-05**, all four open
questions accepted with recommended defaults) · Map: `spec/capability-map.md`

## Overview

Photo metadata + workflows: `order_photos` collection (caption/sort, files stay
on `orders.photos`), camera capture + clipboard paste uploads, caption
edit/apply in the drawer, full-screen lightbox, and best-effort client-side
compression. Additive migration; existing photos backfilled with metadata rows.

## Architecture Decisions

- **Storage unchanged:** files stay on `orders.photos`; `order_photos` rows are
  pure metadata keyed by (order, filename). No re-upload, no file moves.
- **Backfill in migration:** one row per existing photo file (`sort` = current
  index). Down removes only `order_photos`.
- **Compression is best-effort, pure browser:** canvas downscale (>1.5 MB →
  max 1600 px, JPEG 0.85); any failure uploads the original. No new deps.
- **Upload pipeline single path:** all sources (drag, browse, camera capture,
  clipboard paste) converge on the existing `uploadOrderPhotos` flow, which
  now also creates metadata rows.
- **Delete = file + row:** remove the filename from `orders.photos` first
  (existing behavior), then delete the metadata row; orphans tolerated and
  cleaned lazily on next upsert.
- **Lightbox is one component** (`PhotoLightbox.jsx`), focus-trapped, Escape +
  backdrop close, prev/next within the order's photos.
- Fixtures mode keeps an in-memory caption store; unique `requestKey`s
  everywhere (R-032 lesson).

## Task List

### Phase 1: Data foundation

- [ ] Task P1: `order_photos` collection migration + backfill
  - Description: new collection (order relation, filename, caption, sort);
    backfill one row per existing `orders.photos` entry; verify up/down/up on
    a temp `--dir`; repo `pb_data/` untouched.
  - Acceptance:
    - [ ] `migrate up` on fresh + legacy DB; down removes only `order_photos`
    - [ ] Every existing photo gets a row; captions empty; sort = index
    - [ ] Public rules match existing collections
  - Verify: `node scripts/verify-orderphotos-migration.mjs`
  - Dependencies: None · Files: `pb_migrations/`, `scripts/` · Scope: M

- [ ] Task P2: `src/lib/photos.js` helpers (TDD)
  - Description: `shouldCompress(file)`, `compressImage(file)` (canvas, max
    1600 px, JPEG 0.85, original fallback), `validateCaption` (trim, ≤500),
    backfill row mapping.
  - Acceptance: threshold logic exact; compress failure returns original;
    caption trims/clamps.
  - Verify: `npm test` · Dependencies: None · Files: `src/lib/photos.js`, test · Scope: S

- [ ] Task P3: Photo metadata API
  - Description: `listOrderPhotos`, `upsertOrderPhotoMeta`, `deleteOrderPhoto`
    (file + row), `uploadOrderPhotos` creates rows; `getConsignmentDetail`
    merges captions; fixtures-safe caption store; unique `requestKey`s.
  - Acceptance: existing callers/tests green; detail shows captions; orphan
    rows cleaned on upsert.
  - Verify: `npm test` · Dependencies: P1, P2 · Files: `src/lib/api.js`, test · Scope: M

### Checkpoint: Data foundation
- [ ] Migration verified on temp data; helpers/API green; build passes

### Phase 2: Upload sources + captions

- [ ] Task P4: DropZone camera + clipboard paste
  - Description: second input with `capture="environment"`; `paste` handler
    extracting `image/*` items; compression applied in the pipeline; create
    modal + drawer keep working.
  - Acceptance: all four sources flow into `onFiles`; compression runs before
    upload; keyboard/AA intact.
  - Verify: component tests + manual · Dependencies: P2, P3 · Files:
    `src/components/DropZone.jsx`, tests · Scope: M

- [ ] Task P5: Caption edit + lightbox in the drawer
  - Description: caption line under the enlarged preview with **Edit** →
    inline textarea → Save/Cancel (optimistic, rollback + toast); click preview
    opens `PhotoLightbox` (full-screen, caption, prev/next within the order,
    Escape/backdrop close, focus trap + restore).
  - Acceptance: captions persist; empty caption falls back to filename;
    lightbox keyboard-complete; both themes AA.
  - Verify: component tests + manual · Dependencies: P3 · Files:
    `DetailDrawer.jsx`, `PhotoLightbox.jsx`, tests · Scope: M/L

### Phase 3: Verification

- [ ] Task P6: Migration + visual/a11y verification
  - Description: temp-PB backfill check; both-theme screenshots (drawer photo
    + caption edit, lightbox, DropZone sources); axe 0 both themes (incl.
    lightbox); live-PB upload/caption smoke; full gates.
  - Acceptance: no data loss; backfill complete; axe 0; gates green.
  - Verify: script + screenshots `review-artifacts/slice2/media/`
  - Dependencies: P5 · Files: scripts/docs · Scope: S

### Checkpoint: Complete (R1 Media)
- [ ] Spec success criteria 1–8 met; Human review; **R1 checkpoint** — then R2 (`search`)

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| File-first delete leaves orphan rows | Med | Orphan cleanup on next upsert/list; tolerated by design |
| Compression canvas failures (HEIC, etc.) | Med | Try/catch → original file; tests for fallback path |
| Clipboard paste varies by browser | Low | Feature-detect; paste is additive — drag/browse unchanged |
| Lightbox focus trap regressions | Med | Reuse shared `useFocusTrap`; keyboard tests; axe |
| Metadata rows drift from files | Med | Backfill idempotent by (order, filename) key |

## Parallelization

- P1 ∥ P2 — different files.
- P3 after P1+P2; P4 after P3 (pipeline) ∥ P5 after P3 (drawer) — coordinate
  to avoid DropZone/DetailDrawer conflicts: recommend P4 then P5 sequential.
- P6 last; reviewer gates after the data foundation (P1–P3) and at P6.

## Open Questions

- None blocking — spec approved with all four defaults.

---

# Implementation Plan: Slice 2 — R2 Search

Source spec: `spec/SPEC-search.md` (V1, **approved 2026-12-05**, all four open
questions accepted with recommended defaults) · Map: `spec/capability-map.md`

## Overview

⌘K/Ctrl+K command palette + header search: grouped (Customers / Consignments /
Garments), highlighted, deep-linking results over active + archived data —
client-side matching over already-loaded data with a 200 ms debounce. No
schema/migration; the data foundation is the pure matcher/grouping lib.

## Architecture Decisions

- **Pure lib first:** normalization, multi-token substring matching, grouping,
  caps, and highlight ranges in `src/lib/search.js`; components render.
- **Client-side, no new fetches** except the one-time archived list (reuses the
  lifecycle fetch). 200 ms debounce on input processing. PB-backed queries and
  virtualization stay with the `perf` module.
- **One dialog component** (`SearchPalette.jsx`) reusing the shared modal
  a11y pattern (role=dialog, aria-modal, labelled, `useFocusTrap`, restore on
  close). `aria-activedescendant` for the result list; results announced via
  aria-live.
- **Deep-links reuse existing state:** drawer open (active/archive), create
  modal preselect, garment-row temporary highlight — no new data writes.
- **Photo captions** join the garment group from the media module's `photoMeta`.
- Fixtures-safe (search runs over whatever state the app already holds).

## Task List

### Phase 1: Foundation

- [ ] Task S1: `src/lib/search.js` pure helpers (TDD)
  - Description: `normalizeForSearch`, `matchTokens(text, query)`,
    `searchAll({ customers, consignments, query })` → grouped, capped results
    with match ranges; deep-link target resolution (customer → latest
    consignment | create preselect; garment → parent consignment + order id).
  - Acceptance:
    - [ ] Case-insensitive, multi-token AND matching on normalized text
    - [ ] Groups capped at 8; deterministic order (active first, then recency)
    - [ ] Highlight ranges; archived included; empty query → default listing
  - Verify: `npm test` · Dependencies: None
  - Files: `src/lib/search.js`, `src/lib/search.test.js` · Scope: M

- [ ] Task S2: `SearchPalette` component (TDD)
  - Description: dialog shell (shared a11y pattern), input, grouped results
    with highlight, 8-cap + "Show all", empty state, full keyboard nav
    (↑/↓/Enter/Escape/Tab wrap), `aria-activedescendant` + aria-live counts.
  - Acceptance: keyboard-complete; both themes AA; tokens only; no new deps.
  - Verify: component tests · Dependencies: S1
  - Files: `src/components/SearchPalette.jsx`, test · Scope: L

### Checkpoint: Foundation
- [ ] Lib + palette green; build passes (reviewer gate before wiring)

### Phase 2: Wiring

- [ ] Task S3: App wiring + deep-links (TDD)
  - Description: ⌘K/Ctrl+K global shortcut + header search affordance; open/
    close/focus-restore state; 200 ms debounce; lazy archived fetch on first
    open; deep-link handlers (drawer, archive detail, create-modal preselect,
    garment-row highlight with auto-clear); fixtures-safe.
  - Acceptance:
    - [ ] Shortcut works globally; header affordance opens same palette
    - [ ] Every result type deep-links correctly; archived → archive detail
    - [ ] No regression to existing keyboard handlers (board, drawer, modals)
  - Verify: App/component tests + manual · Dependencies: S2
  - Files: `src/App.jsx`, `src/components/Board.jsx` (header area), tests · Scope: M

### Phase 3: Verification

- [ ] Task S4: Visual/a11y verification
  - Description: both-theme screenshots (palette empty/query/results/empty
    state, archive deep-link, garment highlight); axe 0 both themes (palette
    open, results, empty state); live-PB smoke (⌘K → find archived → open
    detail; find garment → drawer highlight); full gates.
  - Acceptance: axe 0; gates green; criteria 1–8 met.
  - Verify: screenshots `review-artifacts/slice2/search/` · Dependencies: S3
  - Files: docs · Scope: S

### Checkpoint: Complete (R2 Search)
- [ ] Spec success criteria 1–8 met; Human review; then `responsive`

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Global ⌘K conflicts with browser/OS shortcuts | Med | Use meta+ctrl both, preventDefault only when handled; test |
| Palette steals focus from existing flows | Med | Shared focus-trap + restore pattern; regression tests for drawer/modals |
| Garment highlight leaks into other rows | Low | Auto-clear on drawer close/unmount; test |
| Archived list not loaded → missing results | Med | One-time lazy fetch on first palette open; loading state |
| Large data slow at scale | Med | Deferred to `perf` (documented); caps keep the palette light |

## Parallelization

- S1 → S2 → S3 → S4 sequential (single component chain); reviewer gates after
  S2 (foundation) and at S4.

## Open Questions

- None blocking — spec approved with all four defaults.

---

# Implementation Plan: Slice 2 — R2 Responsive (Phone only)

Source spec: `spec/SPEC-responsive.md` (V1, **approved 2026-12-05 with Human
scope change: phone only — tablet work removed**; ≥768 keeps the current
desktop layout pixel-unchanged) · Map: `spec/capability-map.md`

## Overview

Make the board usable one-handed on phones (`<768`): single-column floor
cards, touch prev/next status arrows, full-screen drawer sheet, sheet modals +
palette, 2×2 KPI strip. Everything ≥768 stays pixel-identical. CSS-first; no
schema changes.

## Architecture Decisions

- **CSS-first** responsive classes; JS state only where behavior differs
  (touch status arrows are markup present below `md`).
- **Touch status arrows** reuse the exact optimistic status-change path as
  drag (same App handler, same toast/ready/archive behavior).
- **Phone sheets** reuse the existing dialog a11y pattern (focus trap,
  Escape, restore); only geometry changes below `md`.
- **No-regression guard:** pixel-diff at 1440 and 768 vs pre-change HEAD must
  be clean, both themes.
- No new deps; tokens only.

## Task List

### Phase 1: Touch controls + phone board

- [ ] Task R1: Touch status arrows (TDD)
  - Description: compact prev/next status buttons on each order card (visible
    `<md`), wired to the same App status handler as drag.
  - Acceptance: optimistic update + toast/ready/archive identical to drag; ≥44px
    targets; aria-labels; no desktop markup regression.
  - Verify: component tests + gates · Files: `OrderCard.jsx`, `ConsignmentRow.jsx`, `App.jsx`, tests · Scope: M

- [ ] Task R2: Phone board layout (CSS-first)
  - Description: single-column floor cards `<768`; KPI 2×2; header condenses
    (brand + search + theme, wrap-safe).
  - Acceptance: 320/375 no horizontal scroll; lane grouping + counts intact;
    ≥768 pixel-unchanged.
  - Verify: screenshots + pixel-diff script · Files: `Board.jsx`, `ConsignmentRow.jsx`, `KpiStrip.jsx`, `index.css` · Scope: M

### Checkpoint: Phone board works
- [ ] Touch status + single-column board green; pixel-diff ≥768 clean

### Phase 2: Sheets + verification

- [ ] Task R3: Phone sheets — drawer, modals, palette, lightbox (CSS-first)
  - Description: drawer full-screen slide-up sheet `<md`; create/attach/order
    modals full-width sheets `<md`; search palette phone sheet; lightbox
    controls ≥44px on touch.
  - Acceptance: all features reachable one-handed at 320; focus trap/Escape
    unchanged; ≥768 drawer/modals pixel-unchanged.
  - Verify: component tests + screenshots · Files: `DetailDrawer.jsx`, `CreateModal.jsx`, `AttachOrderModal.jsx`, `OrderModal.jsx`, `SearchPalette.jsx`, `PhotoLightbox.jsx`, `index.css` · Scope: L

- [ ] Task R4: Visual/a11y verification
  - Description: screenshots 320/375 (phone) + 1440 (desktop) both themes —
    board, card, drawer, create modal, palette, lightbox; pixel-diff 1440/768
    vs pre-change HEAD = 0; axe 0 at 320 and 1440 both themes; touch-status
    live smoke optional; full gates.
  - Acceptance: spec success criteria 1–7 met.
  - Verify: `review-artifacts/slice2/responsive/` · Files: docs · Scope: S

### Checkpoint: Complete (R2 Responsive)
- [ ] Spec success criteria 1–7 met; Human review; then `pwa`

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Phone CSS leaks into desktop | High | Breakpoint-scoped classes only (`md:`-down); pixel-diff gate at 1440/768 |
| Touch arrows double-fire with drag handlers | Med | Arrows call the same handler; stopPropagation on card click; tests |
| Drawer sheet breaks focus trap on small screens | Med | Reuse shared trap unchanged; keyboard + axe checks |
| KPI wrap shifts card anatomy | Low | 2×2 grid preserved token-only; screenshot both themes |

## Parallelization

- R1 → R2 → R3 → R4 sequential; reviewer gates after R2 (board) and at R4.

## Open Questions

- None blocking — phone-only scope recorded.

---

# Implementation Plan: Slice 2 — R2 PWA

Source spec: `spec/SPEC-pwa.md` (V1, **approved 2026-12-05**, all four open
questions accepted with recommended defaults) · Map: `spec/capability-map.md`

## Overview

Installable Docket: web manifest + generated icons (stages mark), hand-rolled
zero-dependency service worker (cache-first app shell w/ revalidate,
network-first navigations, **network-only `/api/*`**), user-initiated update
toast, offline badge, conditional header Install button. SW PROD-only. No
schema changes; no new runtime dependencies.

## Architecture Decisions

- **Zero-dep SW** in `public/sw.js` (plain JS, no build step): versioned cache
  (`docket-shell-v1`), cache-first same-origin static assets w/ background
  revalidate, network-first navigations w/ cached-shell fallback, network-only
  `/api/*` (never cached), pass-through cross-origin, LRU trim (60 entries).
- **Registration in `src/lib/pwa.js`** (PROD-only gate) — small pure/testable
  functions; `main.jsx` wires events (update found → toast action reload;
  online/offline → badge state).
- **Icons** generated dev-only from `public/favicon.svg` via a Playwright
  screenshot script (`scripts/generate-icons.mjs`) — 192/512/maskable-512/
  apple-180 PNGs into `public/icons/`. No new runtime deps.
- **Update UX:** user-initiated reload via the existing Toast action button.
- **No-regression guard:** pixel-diff 1440/768/320 vs pre-change HEAD clean
  when no install/update/offline state is visible; new states axe 0 both
  themes.

## Task List

### Phase 1: PWA lib + shell

- [ ] Task W1: `src/lib/pwa.js` helpers (TDD)
  - Description: PROD-gated registration, SW update-event handler (waiting
    worker → callback), online/offline transition detector, cache-version
    constants.
  - Acceptance: unit tests for gating/events/transitions; no window access in
    tests without jsdom guards.
  - Verify: `npm test` · Files: `src/lib/pwa.js`, test · Scope: S

- [ ] Task W2: Shell — manifest, icons, SW, wiring, UI states
  - Description: `public/manifest.webmanifest` + generated PNG icons +
    `apple-touch-icon` + meta tags (index.html); `public/sw.js` per strategy;
    `main.jsx` registration + event wiring; header Install button
    (`beforeinstallprompt`-gated); OfflineBadge (`role=status`); update toast
    via existing Toast action.
  - Acceptance: SW inactive in dev; manifest valid; icons present; `/api/*`
    never cached; update toast user-initiated; badge auto-dismisses on
    reconnect; ≥768 pixel-diff clean with no state visible; axe 0 for the new
    states.
  - Verify: component tests + gates · Files: `public/*`, `index.html`,
    `src/main.jsx`, `src/lib/pwa.js`, `src/components/OfflineBadge.jsx`,
    header (App.jsx), tests · Scope: L

### Checkpoint: PWA shell works
- [ ] Gates green; manifest/SW/assets correct (reviewer gate before runtime evidence)

### Phase 2: Runtime verification

- [ ] Task W3: Runtime + visual/a11y verification
  - Description: Playwright against production build + `vite preview`: SW
    registers; second load served from cache; offline → cached shell + badge;
    `/api/*` request-interception proof (network-only); update toast on SW
    change; install event path. Pixel-diff 1440/768/320; axe both themes with
    badge/toast/install visible; screenshots `review-artifacts/slice2/pwa/`.
  - Acceptance: spec success criteria 1–8 met.
  - Verify: runtime script + screenshots · Files: docs · Scope: S/M

### Checkpoint: Complete (R2 PWA)
- [ ] Spec success criteria 1–8 met; Human review; then `perf` closes R2

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| SW caches `/api/*` or realtime | High | Explicit network-only allowlist for `/api/*`; request-interception test |
| Stale shell after deploys (no update prompt) | High | `updatefound` → Reload toast; versioned caches purged on activate |
| PocketBase file URLs cached wrongly | Med | Cross-origin pass-through, never cached |
| Install button layout shift on desktop | Low | Conditional + reserved-free header slot; pixel-diff guard |
| Icon generation drifts from mark | Low | Script renders `public/favicon.svg` directly (single source) |

## Parallelization

- W1 → W2 → W3 sequential; reviewer gate after W2 (code) and at W3 (runtime).

## Open Questions

- None blocking — spec approved with all four defaults.

---

# Implementation Plan: Slice 2 — R2 Perf Hardening

Source spec: `spec/SPEC-perf.md` (V1, **approved 2026-12-05**, all four open
questions accepted with recommended defaults — **scoped realtime is IN**) ·
Map: `spec/capability-map.md`

## Overview

Final R2 module. CI budgets (250 KB gzip initial JS / 40 KB CSS / 150 KB lazy
chunk), React.lazy chunks, archive pagination (50 + Load more, page-aware
search deep-links), scoped view-bound realtime. Summary-only board +
optimistic writes verified as-is. No schema changes.

## Architecture Decisions

- **Budgets first:** measure the current bundle before splitting; budgets go
  in `scripts/check-bundles.mjs` + `npm run check:budgets`, wired after
  `npm run build`; documented in README. One board-approved adjustment
  allowed if reality differs.
- **Lazy via `React.lazy` + `Suspense`**: `DetailDrawer` (+ `PhotoLightbox`,
  `OrderEditRow`), the three modals, `ArchiveScreen`, `SearchPalette`. Keep
  rendered geometry stable (no layout shift). Fixtures mode unaffected.
- **Pagination:** `listArchivedConsignments(page, perPage=50)` → `{ items,
  total }`; ArchiveScreen appends pages with Load more; filters operate on
  loaded pages; search deep-link resolves missing archived targets with an
  id/page-aware fetch; keeps PWA network-only rule intact.
- **Realtime (`src/lib/realtime.js`):** view-bound subscriptions — one
  consignments subscription per mounted view (board/archive), orders
  subscription only while a drawer is open; unsubscribe on unmount/view
  change; own-action echo suppressed (optimistic id set with TTL); one
  refresh on reconnect. No global subscriptions, ever.
- **No new dependencies.** PocketBase SDK covers paging + realtime.

## Task List

### Phase 1: Budgets + lazy chunks

- [ ] Task T1: Budget gate
  - Description: `scripts/check-buckets.mjs` (gzip asset sizes vs budgets
    from spec), `npm run check:budgets`, wire into CI gates + README.
  - Acceptance: measures current reality; passes (or single board-approved
    adjustment with numbers); fails on injected oversized asset.
  - Verify: script + gates · Files: `scripts/`, `package.json`, README · Scope: S

- [ ] Task T2: Lazy chunks
  - Description: `React.lazy` + `Suspense` for DetailDrawer tree, three
    modals, ArchiveScreen, SearchPalette; no layout shift; budget report
    before/after.
  - Acceptance: initial JS shrinks; each lazy chunk ≤150 KB gzip; all
    existing tests green (Suspense-wrapped mounts still findable in tests —
    adjust queries if needed).
  - Verify: gates + bundle report · Files: `App.jsx`, `index.css` (fallback), tests · Scope: M/L

### Checkpoint: Budgets + lazy chunks
- [ ] check:budgets green; lazy chunks split; pixel parity unchanged

### Phase 2: Paging + realtime

- [ ] Task T3: Archive pagination + page-aware search
  - Description: paged `listArchivedConsignments(page, 50)` → `{items,total}`;
    ArchiveScreen Load more (append; filters over loaded); search deep-link
    id-keyed resolve for archived targets not on loaded pages; header count
    uses total.
  - Acceptance: no unbounded fetch remains; filters/deep-links/restore work;
    fixtures-safe paging (session list slices).
  - Verify: api/component tests · Files: `src/lib/api.js`, `ArchiveScreen.jsx`, `SearchPalette.jsx`, `App.jsx`, tests · Scope: M

- [ ] Task T4: Scoped realtime (TDD)
  - Description: `src/lib/realtime.js` subscribe/unsubscribe helpers
    (view-bound consignments subscription; orders only while drawer open;
    echo suppression by optimistic-id TTL set; reconnect = one refresh);
    App wiring for board/archive views + open drawer.
  - Acceptance: no global subscription; other-client changes appear live;
    own actions don't flicker; unsubscribes on unmount; fixtures-safe (no-op
    or simulated feed for tests).
  - Verify: unit + App tests (simulated PB events) · Files: `src/lib/realtime.js`, `App.jsx`, tests · Scope: M/L

### Phase 3: Verification

- [ ] Task T5: Perf evidence
  - Description: bundle report before/after (gzip sizes per chunk); archive
    paging with ≥60 archived records (fixtures or temp PB); realtime
    two-client simulation (direct PB REST mutation on temp PB; live smoke);
    pixel-diff 1440/768/320 = 0; axe both themes; gates + check:budgets;
    screenshots `review-artifacts/slice2/perf/`.
  - Acceptance: spec success criteria 1–8 met.
  - Verify: scripts + screenshots · Files: docs · Scope: S

### Checkpoint: Complete (R2 Perf)
- [ ] Spec success criteria 1–8 met; Human review; **R2 closes**

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Budget unrealistic at first measure | Med | Measure first; single board-approved adjustment with numbers |
| Suspense breaks existing tests (act warnings) | Med | Wrap test renders; keep fallbacks null/minimal so queries resolve after microtask |
| Realtime echo flicker | Med | Optimistic-id TTL suppression; tests for echo path |
| Subscription leak on fast view switches | Med | Unsubscribe in cleanup; test mount/unmount cycles |
| Page-aware deep-link misses | Med | Id-keyed resolve helper + tests |

## Parallelization

- T1 → T2 → reviewer → T3 ∥ T4 (different files; coordinate App.jsx edits —
  recommend sequential: T3 then T4) → T5 (reviewer + implementer evidence).

## Open Questions

- None blocking — realtime approved in scope.
