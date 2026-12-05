# StitchTracker — Handover

**Created:** 2026-12-05
**Repository:** `/Users/akshaybhandare/tools/StitchTracker`
**HEAD at handover:** `3713263` (`docs(board): fix R-032 PB auto-cancel; record R-033/R-034`)
**Working tree:** clean before this file; `HANDOVER.md` is new/uncommitted.
**Live processes:** app `http://localhost:5173`, PocketBase `http://127.0.0.1:8090`.

---

## 1. Where we are exactly (TL;DR)

- **Slice 1 (Active Board) is complete and Human-approved** (Task 12 / O-7 PASS).
- **Slice 2 R1 Customers is complete and Human-approved** (persistent free-text customer profile + consignment-specific sections).
- **Slice 2 R1 Lifecycle is complete and Human-approved** (manual Archive only when Ready, 8s Undo, Archive screen, Restore; no auto-archive).
- **Next module is `editing`.** Its spec is written and **awaiting Human approval** at `spec/SPEC-editing.md`. No editing code has started.
- **Latest fix:** the board was rendering empty because the archive-count request auto-cancelled the active-list request (PocketBase SDK cancels by method+path). Fixed at `10ec4fc` with unique `requestKey`s. Live board now shows **7 consignments**.
- **Gates:** **215/215 tests** (25 files), lint clean, build pass.
- **Data:** 7 consignments, 16 orders, 7 customers; 2 `ready_at`; 0 archived.
- **Migrations:** customers + lifecycle applied to the live `pb_data`; PB was restarted at 19:29 to load the lifecycle migration.

### Last bit of conversation

> Human: "launch a subagent and check why I cannt see seeded consignment"
>
> Coordinator launched a diagnosis subagent. Root cause: the seeded data was present (7 active consignments), but the app's active-list GET was `net::ERR_ABORTED`; `countArchivedConsignments()` hits the same `/api/collections/consignments/records` path and PocketBase's SDK auto-cancels the earlier request. The running PB had also not loaded the lifecycle migration (`archived_at` sort returned 400).
>
> Coordinator fixed the race with unique request keys (`10ec4fc`), restarted PB (lifecycle migration applied), and verified the live app shows **7 rows**, the Archive tab loads, and there are no console errors. `215` tests, lint, build green.
>
> Human: "create a handover document..." (this file).

---

## 2. Project status

### Slice / module matrix

| Area | Status | Evidence / notes |
|---|---|---|
| Slice 1 — Active board (Tasks 1–12) | **Complete, Human sign-off** | `spec/SPEC-active-board.md`; 10/10 criteria; reviewer pre-check + live-PB smoke 5/5. |
| Light theme / TE catalogue (O-8, R-019, R-025) | **Complete, Human approved** | Light v2 + Atelier ledger hero `f3fae1d`; dark palette preserved; axe 0 both themes. |
| R1 Customers (C1–C6) | **Complete, Human approved** | Persistent free-text profile + consignment sections; phone/name matching; auto-fill; drawer edit/apply. 58/58 UI checks, axe 0. |
| R1 Lifecycle (L1–L8) | **Complete, Human approved** | `ready_at`/`archived_at`; Archive only when Ready; 8s Undo; Archive screen filters/Open/Restore; no auto-archive. 36/36 UI checks, axe 0. |
| R1 Editing | **Spec proposed — awaiting approval** | `spec/SPEC-editing.md`; no plan/tasks or code yet. |
| R1 Measurements | Not started | Customer/consignment/order measurement entry (free text currently covers some of this). |
| R1 Media | Not started | Photo captions/descriptions, camera/gallery/clipboard, lightbox, compression. |
| R2 Search | Not started | ⌘K/Ctrl+K global search across active+archived. |
| R2 Responsive | Not started | Phone/tablet floor cards, full-screen drawer. |
| R2 PWA | Not started | Installable app shell. |
| R2 Perf | Not started | Pagination/virtualization, lazy chunks, scoped realtime. |
| Auth | Deferred | LAN/Tailscale-trusted V1. |

### Current gates

```
npm test        → 215 passed (25 files)
npm run lint    → clean
npm run build   → pass
```

Axe evidence (latest modules): 0 violations, light + dark, board/drawer/archive/create.
Artifacts are in `review-artifacts/` (gitignored).

### Live data and services

- App: `http://localhost:5173` (Vite, live PocketBase mode).
- PB: `http://127.0.0.1:8090` (dashboard `/_/`).
- Collections: `consignments` (7), `orders` (16), `customers` (7).
- 0 archived; 2 consignments have `ready_at`.
- Do **not** confuse this with the old fixtures/temp servers on 5174–5202 (stopped).

---

## 3. Files changed

### Working tree

- No uncommitted source changes at handover.
- `HANDOVER.md` (this file) is new and uncommitted.

### Slice 2 diff since `84fbc15` (45 files, ~6,064 insertions)

**Specs / planning / boards**
- `spec/capability-map.md` — Slice 2 approved architecture/releases.
- `spec/SPEC-customers.md` — R1 customers (approved).
- `spec/SPEC-lifecycle.md` — R1 manual archive lifecycle (approved).
- `spec/SPEC-editing.md` — R1 editing (proposed; awaiting approval).
- `tasks/plan.md` — Slice 2 plans (Customers + Lifecycle).
- `tasks/todo.md` — C1–C6, L1–L8, checkpoints.
- `co-ordination.md` — live board, O-10/O-11 orders, message log.
- `master_review.md` — findings R-026–R-034, review log.
- `teenage-engineering-design.md` — light v2 character + Atelier ledger hero.

**Database**
- `pb_migrations/1765000003000_customers.js` — `customers` collection, `customerRecord` relation, profile/consignment text, backfill.
- `pb_migrations/1765000004000_lifecycle.js` — `ready_at`/`archived_at` + backfill.

**Source**
- `src/App.jsx` — create/customer/lifecycle/archive wiring, toast actions, retry/abort handling, view state.
- `src/components/ArchiveScreen.jsx` — archive list, filters, Open/Restore.
- `src/components/CustomerSections.jsx` — two free-text sections.
- `src/components/CreateModal.jsx` — phone + customer typeahead/auto-fill, two sections, deadline validation, garment row layout.
- `src/components/DetailDrawer.jsx` — profile/consignment sections, profile edit/apply, archive action.
- `src/components/Toast.jsx` — optional action button (Undo).
- `src/components/Board.jsx`, `ConsignmentRow.jsx` — archive action, lane keys, light-v2 marks.
- `src/components/KpiStrip.jsx` — Atelier ledger hero.
- `src/components/OrderCard.jsx`, `ThemeToggle.jsx` — light-v2/theme details.
- `src/lib/api.js` — customer/lifecycle/archive helpers + unique `requestKey`s.
- `src/lib/customers.js` — phone/name normalization, matching, snapshot.
- `src/lib/lifecycle.js` — `canArchive`, `nextReadyAt`, archive/restore patches.
- `src/index.css` — TE light v2, paper grid, hero, archive/toast styles.
- `index.html` — favicon + theme-color prehydration.
- `public/favicon.svg` — fixes favicon 404.
- `eslint.config.js` — migration globals.

**Tests (new/updated)**
- `src/App.archive.test.jsx`, `App.customers.test.jsx`, `App.fixtures-customers.test.jsx`, `App.lifecycle.test.jsx`, `App.optimistic.test.jsx`.
- `src/components/ArchiveScreen.test.jsx`, `CustomerSections.test.jsx`, `CreateModal.customers.test.jsx`, `DetailDrawer.test.jsx`, `Toast.test.jsx`.
- `src/lib/api.test.js`, `customers.test.js`, `lifecycle.test.js`.
- `src/theme-aa.test.js` — action-link contrast guard.

**Scripts**
- `scripts/verify-customers-migration.mjs` — temp-PB up/down/up.
- `scripts/verify-lifecycle-migration.mjs` — temp-PB up/down/up.

**Artifacts (gitignored, local)**
- `review-artifacts/theme/v2/` — light v2 + hero screenshots/audits.
- `review-artifacts/slice2/customers/` — create/drawer/axe.
- `review-artifacts/slice2/lifecycle/` — archive/undo/archive screen/axe.
- `review-artifacts/smoke/` — live-PB smoke evidence.

### Recent commit trail

```
3713263 docs(board): fix R-032 PB auto-cancel; record R-033/R-034
10ec4fc fix(R-032): unique request keys for concurrent PocketBase reads
3d92790 docs(slice-2): propose editing spec (in-place edit + reorder)
7048dfc docs(board): close R1 lifecycle with Human sign-off; start editing
c72f612 docs(board): verify lifecycle L6-L8; R1 ready for Human
7ce4f16 feat(L6,L7): archive screen with filters/restore + drawer archive
24733d6 feat(L4,L5): toast undo + archive ready rows
9ff4606/8f104b7/7e54469 — lifecycle migration, guards, API
c09be39/34aea07 — customers create flow/drawer
adaa8ed/477ae80/21fc3ff — customers migration/lib/API
```

---

## 4. What to do next

1. **Approve `spec/SPEC-editing.md`** (four open decisions):
   - Remove order → detach to unassigned (recommended) vs delete.
   - Customer edit → typeahead reassign/create (recommended).
   - Reorder UI → Move up/down buttons (recommended).
   - Archived records editable (recommended / requirement).
2. **Write editing plan + tasks** (`tasks/plan.md`, `tasks/todo.md`): E1 migration `orders.position` + backfill, E2 editing helpers, E3 API, E4 drawer edit mode, E5 add/remove/reorder, E6 verify.
3. **Implement in slices**, with reviewer verification after the data foundation and final UI. Gates + axe both themes + screenshots.
4. **Then R1 Measurements, R1 Media.**
5. **Then R2:** Search (⌘K, grouped/highlight, active+archived), Responsive, PWA, Perf hardening.
6. **Human eyeball/sign-off at each module checkpoint.**
7. **Ops:** restart PocketBase after pulling migrations; do not run `npm run seed` on a non-empty board; use `http://localhost:5173`, not old temp ports.

---

## 5. What is pending

### Blocking / active
- Human approval of `spec/SPEC-editing.md`.
- Editing implementation (plan/tasks not written yet).

### Module backlog (approved map)
- `measurements` — customer/consignment/order measurement entry.
- `media` — photo captions/descriptions, camera/gallery/file/clipboard, lightbox, compression.
- `search` — global ⌘K/Ctrl+K, grouped/highlighted, pagination.
- `responsive` — mobile/tablet floor cards, full-screen drawer.
- `pwa` — installable manifest/service worker/app shell.
- `perf` — lazy chunks, virtualization, scoped realtime, budgets.

### Known issues / notes
- **R-034 (FYI):** `scripts/seed.mjs` ignores `.env`; it uses `process.env.VITE_POCKETBASE_URL` or the `:8090` default. Export it explicitly if the URL differs.
- **PB restart required after new migrations** (it applies migrations at startup only). This bit us with `archived_at`.
- **Do not archive automatically** — that was explicitly removed by the Human.
- Auth/multi-user remains deferred (LAN/Tailscale trusted).
- Seed data already exists; `npm run seed` will skip because the board is non-empty.

---

## 6. Conversation summary (all major turns)

1. **Slice 1 build-out** — restored the React/Vite/PocketBase scaffold, ported the atelier design, built the active board, creation/drawer/photo slices, and fixed review items R-001–R-018 (creation no-op, data layer, drawer photos, StrictMode, dialog a11y).
2. **Light theme (teenage engineering)** — added the TE light theme + toggle (dark default), fixed 27 light contrast nodes (R-019), punched up hierarchy (Task 11), fixed R-020–R-024, and completed Task 12 pre-check + live-PB smoke.
3. **Light v2 / R-025** — Human said light was boring; installed the editorial catalogue direction (carbon lane bars, masthead, paper grid, card anatomy, Atelier ledger KPI hero) and got Human approval of Task 12.
4. **Slice 2 scoping** — capability map approved: no auto-archive (manual Archive + Restore), customer = one person with persistent + consignment free-text sections, two releases. Decisions: `order_photos` collection, two releases, PWA targets.
5. **R1 Customers** — C1–C6: migration/backfill, phone/name matching, free-text profile sections, create auto-fill, drawer edit/apply. Fixed R-026–R-031 (contrast hover, lane key, favicon, false load toast, phone-only name, garment deadline fallback, title input width). 58/58 UI checks, axe 0; Human approved.
6. **R1 Lifecycle** — L1–L8: `ready_at`/`archived_at`, Archive only when Ready, 8s Undo toast, Archive screen with filters/Open/Restore, drawer Archive; no auto-archive. 36/36 UI checks, axe 0; Human approved.
7. **R1 Editing spec** — proposed drawer edit mode (customer/typeahead, deadline, notes, add/remove/reorder orders, per-garment fields, optimistic saves, archived editable, `orders.position` migration). Awaiting approval.
8. **Seed-data diagnosis** — Human could not see seeded consignments. Subagent found 7 active records but an SDK auto-cancel race between the archive count and the active list; also the lifecycle migration was not loaded. Fixed R-032 (`10ec4fc`), restarted PB, verified 7 rows + Archive tab; R-033/R-034 recorded.
9. **Handover** — this document.

---

## 7. Quick start / commands

```bash
# App + PocketBase (already running at :5173 / :8090)
npm run dev
./pocketbase serve --http=127.0.0.1:8090

# Gates
npm test
npm run lint
npm run build

# Migration verification (throwaway PB, does not touch pb_data)
node scripts/verify-customers-migration.mjs
node scripts/verify-lifecycle-migration.mjs

# Seed (only on an empty board)
npm run seed
```

**Key docs**
- `AGENTS.md` — agent/skill rules.
- `co-ordination.md` — live board/orders/message log.
- `master_review.md` — findings + evidence.
- `spec/capability-map.md` — Slice 2 module map.
- `teenage-engineering-design.md` — light-theme design source.
- `README.md` — setup/startup.
