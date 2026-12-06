# Todo: Active Board (Slice 1)

Source: `tasks/plan.md` · Spec: `spec/SPEC-active-board.md`

## Phase 1: Foundation

- [x] Task 1: Restore scaffold + toolchain
  - Acceptance: `npm run dev`, `npm run build`, `npm test`, `npm run lint` all run; no secrets committed
  - Verify: all four commands exit 0
  - Files: `package.json`, `vite.config.js`, `tailwind.config.js`, `postcss.config.js`, `src/index.css`, `src/main.jsx`

- [x] Task 2: PocketBase standing + collections
  - Acceptance: PocketBase serves locally; `consignments` + `orders` collections exist; `pb_data/` + binary gitignored; SDK connects
  - Verify: create record via PB admin, read via node script
  - Dependencies: Task 1
  - Files: `pb_migrations/` (or setup script), `.gitignore`, `README.md`, `src/pocketbase.js`

- [x] Task 3: Design system port (invoke `frontend-design` skill)
  - Acceptance: HTML tokens as Tailwind utilities; base layer matches HTML (body, scrollbars, ambient bg); side-by-side identical
  - Verify: visual side-by-side; `npm run build` passes
  - Dependencies: Task 1
  - Files: `tailwind.config.js`, `src/index.css`, `index.html`

### Checkpoint: Foundation
- [x] dev/build/test/lint pass; app shell renders correct dark atelier styling vs HTML

## Phase 2: Board Core

- [x] Task 4: Domain libs + tests (TDD)
  - Acceptance: stats/ready/overdue/due-soon/sort/filters match HTML rules; full unit coverage of libs
  - Verify: `npm test`
  - Dependencies: Task 3
  - Files: `src/lib/status.js`, `dates.js`, `stats.js`, `*.test.js`

- [x] Task 5: Board UI (fixture data)
  - Acceptance: rows/cards/lane counts/progress/countdown/ready glow+CTA match HTML; filters + collapse work; workshop-voice empty state
  - Verify: visual side-by-side; component tests
  - Dependencies: Task 4
  - Files: `src/components/Board.jsx`, `ConsignmentRow.jsx`, `OrderCard.jsx`, `EmptyState.jsx`, `App.jsx`, `KpiStrip.jsx`, `Brand.jsx`, `src/fixtures/consignments.js`, tests
  - Note: drag-and-drop fully implemented locally (not stubbed); Task 6 adds persistence. Ready CTA rendered as a prominent badge — "Mark Delivered" button deferred with the Archive slice (spec out-of-scope wins over success-criteria wording).

- [x] Task 6: Live data + optimistic drag
  - Acceptance: board loads active PB data; drag updates instantly + persists; toast on ready; failure reverts
  - Verify: manual drag + reload; drop-handler test
  - Dependencies: Tasks 2, 5
  - Files: `src/lib/api.js`, `ConsignmentRow.jsx`, `OrderCard.jsx`, `App.jsx`, `Toast.jsx`

### Checkpoint: Board Core
- [x] PB → board → drag → persists → stats/toast; tests + build pass; human review — **pending human eyeball of http://localhost:5173**

## Phase 3: Creation

- [x] Task 7: Create Consignment modal
  - Acceptance: HTML-parity modal (validation + deadline warning); persists consignment + N orders; appears on board
  - Verify: manual create; validation tests
  - Dependencies: Task 6
  - Files: `src/components/CreateModal.jsx`, `src/lib/api.js`, tests

- [x] Task 8: Standalone order + attach modal (OrderModal + AttachOrderModal + UnassignedStrip)
  - Acceptance: create order standalone; attach to consignment later; appears in correct lane; token-styled UI
  - Verify: manual flow; attach transition test
  - Dependencies: Task 7
  - Files: `src/components/AttachOrderModal.jsx`, `src/lib/api.js`, tests

- [x] Task 9: Photo upload + thumbnails
  - Acceptance: drag-drop photos in creation + drawer persist; board card shows primary `_thumb` + count; failure toast
  - Verify: manual upload/reload; drop-zone test
  - Dependencies: Tasks 7, 8
  - Files: `src/components/DropZone.jsx`, `OrderCard.jsx`, `CreateModal.jsx`, `api.js`, tests

### Checkpoint: Creation
- [x] Full create path with photos works (72 tests, live API e2e 9/9); human review pending

## Phase 4: Drawer + Polish

- [x] Task 10: Detail drawer
  - Acceptance: lazy full-detail fetch on open; orders/statuses/notes/photos shown; enlarged photo preview; Escape/backdrop/button close
  - Verify: manual; lazy-load test
  - Dependencies: Task 9
  - Files: `src/components/DetailDrawer.jsx`, `api.js`, tests

- [x] Task 11: Craft pass (invoke `frontend-design` skill)
  - Acceptance: skill critique performed + findings applied/deferred; keyboard walk (tab, Escape, visible focus); no layout shift; motion matches HTML curve
  - Verify: keyboard walk; side-by-side review
  - Dependencies: Task 10
  - Files: components + `src/index.css`

- [x] Task 12: Final verification
  - Acceptance: all 10 spec success criteria checked; test/lint/build green; README documents PB startup
  - Verify: reviewer pre-check 1–10 PASS + live-PB smoke 5/5 + **Human sign-off 2026-12-05** ("I really like it, I approve the task 12")
  - Dependencies: Task 11
  - Files: `README.md`, fixes as needed
  - Note: gates 111 tests / lint / build green; R-020–R-024 verified; R-025 (light v2 + Atelier ledger hero) verified with Human approval @ `f3fae1d`; axe 0 both themes.

### Checkpoint: Complete
- [x] Spec success criteria met (Human O-7 PASS); ready for slice 2 planning

---

# Slice 2 — R1 Customers

Source spec: `spec/SPEC-customers.md` · Plan: `tasks/plan.md` § Slice 2 — R1 Customers

- [x] Task C1: Additive schema + backfill migration
  - Acceptance: `customers` collection + `customerRecord`/`profileText`/`consignmentText`; legacy rows linked, `customer` text preserved, keys indexed, no data loss
  - Verify: temp PB `--dir` with legacy records → `migrate up` → read back links/keys
  - Dependencies: None
  - Files: `pb_migrations/`, `scripts/`

- [x] Task C2: Customer identity + snapshot lib (TDD)
  - Acceptance: phone-before-name match, normalized keys, ambiguity returned as a list, snapshot copies text verbatim
  - Verify: `npm test` (focused + full)
  - Dependencies: None
  - Files: `src/lib/customers.js`, `src/lib/customers.test.js`

- [x] Task C3: Customer API helpers
  - Acceptance: customer find/create/update-profile/apply; consignment create writes link + both text blocks; existing creation path green
  - Verify: `npm test`
  - Dependencies: C1, C2
  - Files: `src/lib/api.js`, `src/lib/api.test.js`

### Checkpoint: Data foundation
- [ ] Migration verified on legacy data; libs/API tests green; build passes

- [x] Task C4: Create-modal typeahead + two free-text sections
  - Acceptance: repeat customer auto-fills profile; new customer creates profile; consignment text never writes profile; Remember off leaves profile unchanged; ambiguous name prompts
  - Verify: component tests + manual repeat-customer create; axe both themes
  - Dependencies: C2, C3
  - Files: `src/components/CreateModal.jsx`, `src/components/CustomerSections.jsx`, tests

### Checkpoint: Create flow
- [x] Repeat-customer auto-fill works end-to-end; tests + build green; Human approved ("proceed to next task")

- [x] Task C5: Drawer two sections + profile edit/apply
  - Acceptance: both sections render; profile read-only until Edit profile; profile edits future-only; Apply copies current text; keyboard accessible; no measurement grid
  - Verify: component tests + manual edit/apply; axe both themes
  - Dependencies: C4
  - Files: `src/components/DetailDrawer.jsx`, `src/components/CustomerSections.jsx`, tests

- [x] Task C6: Migration + visual verification pass
  - Acceptance: zero data loss; every legacy consignment linked; axe 0 light+dark; `npm test && npm run lint && npm run build` green
  - Verify: script + screenshots `review-artifacts/slice2/customers/`
  - Dependencies: C5
  - Files: `scripts/`, docs

### Checkpoint: Complete (R1 Customers)
- [x] Spec success criteria 1–8 met (reviewer 58/58, axe 0); **Human sign-off 2026-12-05** ("proceed to next task")

---

# Slice 2 — R1 Lifecycle

Source spec: `spec/SPEC-lifecycle.md` · Plan: `tasks/plan.md` § Slice 2 — R1 Lifecycle

- [x] Task L1: Additive `ready_at`/`archived_at` migration + backfill
  - Acceptance: fresh + legacy DB up/down; archived/all-finished rows timestamped; no data loss
  - Verify: temp PB up/down/up
  - Dependencies: None · Files: `pb_migrations/`, `scripts/`

- [x] Task L2: `src/lib/lifecycle.js` guards/helpers (TDD)
  - Acceptance: `canArchive` rejects not-ready; ready timestamp set/clear; restore clears archived_at
  - Verify: `npm test`
  - Dependencies: None · Files: `src/lib/lifecycle.js`, test

- [x] Task L3: Lifecycle API helpers
  - Acceptance: map readyAt/archivedAt; setReadyAt/archive/restore/listArchived; fixtures safe
  - Verify: `npm test`
  - Dependencies: L1, L2 · Files: `src/lib/api.js`, `api.test.js`

### Checkpoint: Data foundation
- [x] Migration verified; libs/API green; build passes

- [x] Task L4: Toast action support (Undo)
  - Acceptance: optional action button runs callback + dismisses; existing toasts unchanged
  - Verify: component test
  - Dependencies: None · Files: `src/components/Toast.jsx`, test

- [x] Task L5: Ready-row Archive + 8s Undo + `ready_at`
  - Acceptance: Archive only when ready; leaves board; Undo restores; ready_at set/clear; rollback on failure
  - Verify: component/App tests + manual
  - Dependencies: L2–L4 · Files: `ConsignmentRow.jsx`, `Board.jsx`, `App.jsx`, tests

### Checkpoint: Board archive works
- [x] Archive + Undo round-trip; active board excludes archived; gates green

- [x] Task L6: Archive screen + header link
  - Acceptance: lazy list, text/date/customer filters, Open + Restore; archived excluded from active; keyboard + axe
  - Verify: component tests + manual; axe both themes
  - Dependencies: L3, L5 · Files: `ArchiveScreen.jsx`, `App.jsx`, tests

- [x] Task L7: Drawer Archive action
  - Acceptance: only for active ready rows; accessible
  - Verify: component test
  - Dependencies: L5 · Files: `DetailDrawer.jsx`, tests

- [x] Task L8: Migration + visual/a11y verification
  - Acceptance: temp-PB backfill clean; axe 0; gates green
  - Verify: script + screenshots `review-artifacts/slice2/lifecycle/`
  - Dependencies: L6, L7 · Files: scripts/docs

### Checkpoint: Complete (R1 Lifecycle)
- [x] Spec success criteria 1–7 met (36/36, axe 0); **Human sign-off 2026-12-05** ("approve")

---

# Slice 2 — R1 In-Place Editing

Source spec: `spec/SPEC-editing.md` (approved 2026-12-05) · Plan: `tasks/plan.md` § Slice 2 — R1 Editing

Decisions (Human-approved defaults): remove = **detach to unassigned**; customer
edit = **typeahead reassign/create**; reorder = **Move up / Move down**;
**archived editable**.

- [x] Task E1: `orders.position` migration + backfill
  - Acceptance: fresh + legacy DB up/down/up; positions from `created`; lists keep historical order; repo `pb_data/` untouched
  - Verify: `node scripts/verify-editing-migration.mjs`
  - Dependencies: None · Files: `pb_migrations/`, `scripts/`

- [x] Task E2: `src/lib/editing.js` helpers (TDD)
  - Acceptance: `validateEdit` names first missing field; `assignPositions`/`reorderedPositions` gap-free; detach = relation clear
  - Verify: `npm test`
  - Dependencies: None · Files: `src/lib/editing.js`, test

- [x] Task E3: Editing API helpers
  - Acceptance: updateConsignment/updateOrder/createOrderForConsignment/removeOrderFromConsignment(detach)/reorderOrders; sort by `position, created`; fixtures-safe; existing callers green
  - Verify: `npm test`
  - Dependencies: E1, E2 · Files: `src/lib/api.js`, test

### Checkpoint: Data foundation
- [x] Migration verified on temp data; libs/API green; build passes (reviewer gate before UI)

- [x] Task E4: Drawer edit mode — consignment fields
  - Acceptance: Edit action → inputs for customer (typeahead)/deadline/notes; Save/Cancel; dirty-confirm; validation; keyboard + both themes
  - Verify: component tests + manual
  - Dependencies: E3 · Files: `src/components/DetailDrawer.jsx`, tests
  - Note: committed `dea0b90`; also added `updateCustomer` (name/phone + keys) to `api.js`.

- [x] Task E5: Order rows — edit/add/detach/reorder
  - Acceptance: per-garment fields + Move up/Down/Remove/Add garment; optimistic save + rollback; detached order in unassigned strip; archived editable
  - Verify: component/App tests + manual
  - Dependencies: E4 · Files: `DetailDrawer.jsx`, `OrderEditRow.jsx`, `App.jsx`, tests
  - Note: committed `b2f0d23`; ArchiveScreen `reloadToken` refreshes archived list after an archived edit. Known deviation: edit phone field starts blank (list API does not expose stored customer phone); non-empty phone updates the matched customer, blank preserves it.

- [x] Task E6: Migration + visual/a11y verification
  - Acceptance: no data loss; axe 0 light+dark (drawer edit/board/archive); gates green
  - Verify: script + screenshots `review-artifacts/slice2/editing/`
  - Dependencies: E5 · Files: scripts/docs
  - Reviewer 2026-12-05: gates **293/293** + build/lint green; fixtures 46/46; live smoke PASS (Rhea reorder persisted+restored). Reopen fix `5e6d2f0` re-checked at `072ac5c`: axe drawer edit **light 0 / dark 0** (was light 1); header Cancel 8.16:1 light / 6.18:1 dark, Save 18.03:1 light / 16.32:1 dark; focus wrap Add garment↔Save (R-035). Artifacts `review-artifacts/slice2/editing/`.

### Checkpoint: Complete (R1 Editing)
- [x] Spec success criteria 1–8 met (reviewer: 46/46 fixtures, axe 0 both themes, live smoke PASS); **Human sign-off 2026-12-05** ("approve")

---

# Slice 2 — R1 Media

Source spec: `spec/SPEC-media.md` (approved 2026-12-05) · Plan: `tasks/plan.md` § Slice 2 — R1 Media

Decisions (Human-approved defaults): files stay on `orders.photos` + `order_photos`
metadata rows; compression 1.5 MB / 1600 px / JPEG 0.85; delete = single click;
lightbox = that order's photos.

- [x] Task P1: `order_photos` collection migration + backfill
  - Acceptance: fresh + legacy DB up/down/up; one row per existing photo (sort = index); repo `pb_data/` untouched
  - Verify: `node scripts/verify-orderphotos-migration.mjs`
  - Dependencies: None · Files: `pb_migrations/`, `scripts/`

- [x] Task P2: `src/lib/photos.js` helpers (TDD)
  - Acceptance: `shouldCompress`/`compressImage` (canvas, fallback to original), `validateCaption` (trim ≤500)
  - Verify: `npm test`
  - Dependencies: None · Files: `src/lib/photos.js`, test

- [x] Task P3: Photo metadata API
  - Acceptance: list/upsert/delete (file+row)/upload-creates-rows; detail merges captions; fixtures-safe; requestKeys; existing callers green
  - Verify: `npm test`
  - Dependencies: P1, P2 · Files: `src/lib/api.js`, test

### Checkpoint: Data foundation
- [x] Migration verified on temp data; helpers/API green; build passes (reviewer gate before UI)

- [x] Task P4: DropZone camera capture + clipboard paste
  - Acceptance: drag/browse/camera/paste all flow into upload; compression in pipeline; keyboard + AA
  - Verify: component tests + manual
  - Dependencies: P3 · Files: `src/components/DropZone.jsx`, tests

- [x] Task P5: Caption edit + lightbox in drawer
  - Acceptance: caption Edit/Save/Cancel (optimistic, rollback); lightbox full-screen, prev/next, Escape, focus trap + restore; empty caption → filename
  - Verify: component tests + manual
  - Dependencies: P3 · Files: `DetailDrawer.jsx`, `PhotoLightbox.jsx`, tests

- [x] Task P6: Migration + visual/a11y verification
  - Acceptance: no data loss; backfill complete; axe 0 both themes (incl. lightbox); live smoke; gates green
  - Verify: script + screenshots `review-artifacts/slice2/media/`
  - Dependencies: P5 · Files: scripts/docs

### Checkpoint: Complete (R1 Media)
- [x] Spec success criteria 1–8 met (reviewer: 29/29 live repro, axe 0 both themes, compression verified); **Human sign-off 2026-12-05** ("approve")

### Checkpoint: R1 complete
- [x] **R1 Workshop essentials CLOSED 2026-12-05** — Customers ✅ · Lifecycle ✅ · Editing ✅ · Media ✅ · Measurements (WONTFIX — free-form text stays). Next: R2 `search` → `responsive` → `pwa` → `perf`.
  - Reviewer 2026-12-05 @ `ca43d19`: criteria **1–8 verified** — live delete removes file+row (no orphans), axe **0** light board/drawer/lightbox + dark drawer, gates **350 tests**/lint/build. **R1 Media ready for Human eyeball**; only Human sign-off remains.

---

# Slice 2 — R2 Search

Source spec: `spec/SPEC-search.md` (approved 2026-12-05) · Plan: `tasks/plan.md` § Slice 2 — R2 Search

Decisions (Human-approved defaults): client-side substring matching; customer deep-link = latest consignment drawer (fallback create preselect); garment deep-link = drawer + row highlight; photo captions included.

- [x] Task S1: `src/lib/search.js` pure helpers (TDD)
  - Acceptance: normalize + multi-token match + grouped/capped results + highlight ranges + deep-link resolution; archived included; empty query default listing
  - Verify: `npm test` · Files: `src/lib/search.js`, test
  - Note: committed `9e390dd`; 19 focused tests (normalization, AND matching, groups/caps, highlights, archived markers, target resolution).

- [x] Task S2: `SearchPalette` component (TDD)
  - Acceptance: dialog a11y, grouped highlighted results, 8-cap + Show all, empty state, full keyboard nav, focus trap + restore, both themes
  - Verify: component tests · Dependencies: S1 · Files: `src/components/SearchPalette.jsx`, test
  - Note: committed `a5cede2`; 13 component tests (dialog/focus, groups + `<mark>`, cap/Show all, cross-group arrows, Enter/Escape/Tab, aria-live/activedescendant, empty/loading, backdrop, focus restore). App/header wiring remains O-14B; axe/screenshots remain S4.

### Checkpoint: Foundation
- [x] Lib + palette green; build passes (reviewer gate before wiring) — gates: **382 tests**, lint clean, build pass

- [x] Task S3: App wiring + deep-links (TDD)
  - Acceptance: ⌘K/Ctrl+K + header affordance; debounce 200 ms; lazy archived fetch; deep-links (drawer/archive/create-prefill/garment highlight); no keyboard regressions
  - Verify: App tests + manual · Dependencies: S2 · Files: `src/App.jsx`, header, tests
  - Note: committed `f0b0c82`; 18 new tests (13 App + 3 palette + 2 API: shortcut/repeat/preventDefault, fake-timer debounce, lazy fetch once + loading, customer/consignment/archive/garment deep-links, create prefill, garment highlight auto-clear + close, Escape coexistence) + `listCustomers` API test. Palette reset semantics now own expansions (query/reopen) and “Show all” sits outside every listbox. Gates: **400 tests**, lint clean, build pass.

- [x] Task S4: Visual/a11y verification
  - Acceptance: axe 0 both themes; screenshots `review-artifacts/slice2/search/`; keyboard walk; gates green
  - Verify: screenshots + script · Dependencies: S3 · Files: docs
  - Note: axe wcag2a/aa + 21a/aa **0 violations** for dark+light × palette default/query/empty; screenshots + JSON in `review-artifacts/slice2/search/` (default, query+highlight, empty, Show-all expanded, garment-highlight drawer); keyboard walk ⌘K→type→arrows→Enter→drawer→Escape restores `search-trigger`. Fixtures `:5190` (`VITE_POCKETBASE_URL=`), no PB writes.

### Checkpoint: Complete (R2 Search)
- [ ] Spec success criteria 1–8 met (fixtures + axe evidence); Human review; then `responsive`

---

# Slice 2 — R2 Responsive (Phone only)

Source spec: `spec/SPEC-responsive.md` (approved 2026-12-05, **phone only**; ≥768 desktop unchanged) · Plan: `tasks/plan.md` § Slice 2 — R2 Responsive

- [x] Task R1: Touch status arrows (TDD)
  - Acceptance: prev/next arrows `<md` wired to same optimistic status path; ≥44px; aria-labels; no desktop regression
  - Verify: component tests · Files: `OrderCard.jsx`, `ConsignmentRow.jsx`, `App.jsx`, tests
  - Note: phone-only (`md:hidden`) prev/next arrows call the same `onStep → setStatus` path as drag; status-aware aria-labels, disabled at graph ends, `stopPropagation` + `draggable={false}`, 44px targets; desktop arrow group unchanged at ≥768.

- [x] Task R2: Phone board layout (CSS-first)
  - Acceptance: single-column floor cards `<768`; KPI 2×2; header condenses; 320/375 no horizontal scroll; ≥768 pixel-unchanged
  - Verify: screenshots + pixel-diff · Files: `Board.jsx`, `ConsignmentRow.jsx`, `KpiStrip.jsx`, `index.css`
  - Note: cards stack in one column with a phone-only lane label/count rendered by CSS `::before` (no extra DOM); KPI flattens to a 2×2 grid via `display:contents` below `md`; header wraps and hides the tagline; demo banner wraps. 320/375 scrollWidth == viewport; pixel-diff vs HEAD at 1440/768 = **0** (dark + light; board/drawer/modal). KPI 2×2 is CSS-only, so `KpiStrip.jsx` markup is unchanged.

### Checkpoint: Phone board works
- [x] Touch status + single-column board green; pixel-diff ≥768 clean (0 px at 1440/768, both themes)

- [x] Task R3: Phone sheets — drawer, modals, palette, lightbox (CSS-first)
  - Acceptance: drawer full-screen sheet `<md`; modals + palette sheets `<md`; lightbox ≥44px controls; all reachable at 320
  - Verify: component tests + screenshots · Files: `DetailDrawer.jsx`, modals, `SearchPalette.jsx`, `PhotoLightbox.jsx`, `index.css`
  - Note: `d18cd87` full-screen slide-up drawer (sticky header, safe-area body), full-width modal/palette sheets, stacked garment rows, 44px lightbox controls; `c61d438` touch sweep fix (44×44 sheet actions, photo-remove 44px hit area). Scoped to `max-width:767px`; 6 component tests (`ResponsiveSheets.test.jsx`).

- [x] Task R4: Visual/a11y verification
  - Acceptance: screenshots 320/375/1440 both themes; pixel-diff 1440/768 = 0; axe 0 phone + desktop both themes; gates green
  - Verify: `review-artifacts/slice2/responsive/` · Files: docs
  - Note: pixel-diff **12/12 = 0 px (maxΔ0)** vs O-16A baselines (1440/768 × dark/light × board/drawer/create modal); axe **16/16 = 0 violations** (320/1440 × dark/light × drawer/create/palette/lightbox); keyboard walk + palette-over-drawer + lightbox arrows/Escape PASS; 320/375 no h-scroll, 0 sheet controls <44px. Artifacts `review-artifacts/slice2/responsive/sheets/`.

### Checkpoint: Complete (R2 Responsive)
- [x] Spec success criteria 1–7 met (pixel-diff 0, axe 0, keyboard/touch verified; R3 `d18cd87` + `c61d438`); **Human sign-off 2026-12-05** ("approve")
- [ ] Human review; then `pwa`

---

# Slice 2 — R2 PWA

Source spec: `spec/SPEC-pwa.md` (approved 2026-12-05) · Plan: `tasks/plan.md` § Slice 2 — R2 PWA

Decisions (Human-approved defaults): hand-rolled zero-dep SW; user-initiated update toast; conditional header Install button; read-only offline shell + badge.

- [x] Task W1: `src/lib/pwa.js` helpers (TDD)
  - Acceptance: PROD-only registration gate; SW update-event handler; online/offline transitions; cache constants
  - Verify: `npm test` · Files: `src/lib/pwa.js`, test
  - Commit `9065046`; 11 TDD tests.

- [x] Task W2: Shell — manifest, icons, SW, wiring, UI states
  - Acceptance: manifest + generated icons + apple-touch; zero-dep SW (cache-first shell, network-only /api/*); PROD-only registration; Install button; OfflineBadge; update toast; ≥768 pixel-diff clean; axe 0 new states
  - Verify: component tests + gates · Files: `public/*`, `index.html`, `main.jsx`, `OfflineBadge.jsx`, header, tests
  - Manifest/icons/sw, PROD-only registration, update toast + offline badge + install button; 437 tests total. Pixel-diff/axe left to W3 runtime verification.

### Checkpoint: PWA shell works
- [x] Gates green; manifest/SW/assets correct (reviewer gate before runtime evidence)
- [ ] Reviewer gate (O-18B runtime evidence follows)

- [x] Task W3: Runtime + visual/a11y verification
  - Acceptance: preview build: SW registers, cached second load, offline shell + badge, /api/* never cached (interception proof), update toast; pixel-diff clean; axe 0; screenshots `review-artifacts/slice2/pwa/`
  - Verify: runtime script + screenshots · Files: docs
  - Note: production build (`VITE_POCKETBASE_URL` → throwaway PB `:8093`) served with `vite preview` `:4173`; SW `docket-shell-v1` = `index.html` + hashed JS/CSS; offline reload served Document/CSS/JS from SW with `OfflineBadge` (`role=status`) and auto-hidden on reconnect; `/api/*` failed offline (ERR_INTERNET_DISCONNECTED) with **0** API cache keys and **0** cached API responses; v1→v2 update toast + Reload activated the new controller and purged v1 (then reverted); synthetic `beforeinstallprompt` install button (prompt + `appinstalled` hide, 44×44 at 320); pixel-diff **0 px** (4/4, 1440/768 dark+light vs O-16B); axe **6/6 runs = 0 violations** (offline badge dark/light, update toast dark/light, install 320 dark/light). Evidence: `review-artifacts/slice2/pwa/` (`pwa-runtime.json`, `axe-results.json`, `pixel-diff.json`, screenshots).

### Checkpoint: Complete (R2 PWA)
- [x] Spec success criteria 1–8 met (W3 runtime evidence: SW lifecycle/cache, offline shell + badge, `/api/*` network-only, update toast, install path, pixel-diff 0, axe 0); **Human sign-off 2026-12-06** ("approve")
- [ ] Human review; then `perf` closes R2

---

# Slice 2 — R2 Perf Hardening

Source spec: `spec/SPEC-perf.md` (approved 2026-12-05, realtime IN) · Plan: `tasks/plan.md` § Slice 2 — R2 Perf

Decisions (Human-approved defaults): scoped realtime built now; archive pages of 50 + Load more; virtualization deferred; budgets 250KB initial / 40KB CSS / 150KB lazy (one adjustment allowed with numbers).

- [x] Task T1: Budget gate
  - Acceptance: `scripts/check-bundles.mjs` + `npm run check:budgets` wired into gates; measures current reality; README documents budgets
  - Verify: script + gates · Files: `scripts/`, `package.json`, README
  - Note: `498fd76`; 12 script tests; pre-T2 baseline initial JS **111.4 KB** gzip / CSS **10.2 KB** (within 250/40).

- [x] Task T2: Lazy chunks
  - Acceptance: React.lazy for drawer tree/modals/archive/palette; initial JS shrinks; chunks ≤150KB; no layout shift; tests green
  - Verify: gates + bundle report · Files: `App.jsx`, `index.css`, tests
  - Note: initial JS **98.4 KB** gzip (from 111.4), CSS **10.2 KB**, 9 lazy chunks all ≤ **6.8 KB**; overlays use `fallback={null}` (fixed), Archive keeps a `min-h-[60vh]` area; 450 tests.

### Checkpoint: Budgets + lazy chunks
- [x] check:budgets green; lazy split done; pixel parity unchanged (reviewer gate)

- [x] Task T3: Archive pagination + page-aware search
  - Acceptance: paged fetch (50) + Load more; filters over loaded pages; page-aware deep-links; no unbounded fetch; fixtures-safe
  - Verify: api/component tests · Files: `src/lib/api.js`, `ArchiveScreen.jsx`, `SearchPalette.jsx`, `App.jsx`, tests
  - Note: `src/lib/archivePaging.js` (50/page math, normalize/append/realtime reducer); `listArchivedConsignments({page,perPage}) → {items,total}` + `getArchivedConsignmentsById`; ArchiveScreen Load more (44px) + total header + filters over loaded pages; `resolveArchivedConsignment` fetches unloaded ids. App paging wiring is in the T4 commit (App.jsx diff is inseparable across T3/T4).

- [x] Task T4: Scoped realtime (TDD)
  - Acceptance: view-bound subscriptions; orders only while drawer open; echo suppression; reconnect refresh; no global subscription; fixtures-safe
  - Verify: unit + App tests · Files: `src/lib/realtime.js`, `App.jsx`, tests
  - Note: `src/lib/realtime.js` (`subscribeConsignments` per mounted view, `subscribeOrders` for drawer lifetime, optimistic-id TTL echo suppression, coalesced online reconnect refresh). App wiring includes the T3 paging changes (inseparable App.jsx diff); `DetailDrawer.refreshToken` refetches an open detail without flicker.

- [x] Task T5: Perf evidence
  - Acceptance: bundle before/after; archive paging ≥60 records; realtime two-client simulation + live smoke; pixel-diff 0; axe 0; gates + budgets green
  - Verify: `review-artifacts/slice2/perf/` · Files: docs
  - Reviewer 2026-12-06 @ `4417773`: evidence produced in `review-artifacts/slice2/perf/` — paging, deep-link, pixel-diff (max 0.0174%), axe 0, gates/budgets green; **blocked** by realtime view-swap regression (O-19B REOPENED, R-038). T5 stays open until T4 fix lands.

### Checkpoint: Complete (R2 Perf)
- [x] Spec success criteria 1–8 met (T5 evidence + R-038 live recheck: swap 513 ms; budgets PASS); **Human sign-off 2026-12-06** ("approve")

### Checkpoint: R2 complete
- [x] **R2 FIND & FIELD CLOSED 2026-12-06** — Search ✅ · Responsive ✅ (phone-only) · PWA ✅ · Perf ✅. **Slice 2 capability map fully delivered.**
