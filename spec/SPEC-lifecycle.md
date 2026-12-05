# Spec: Manual Archive Lifecycle (Slice 2, R1) — V1

Status: **proposed** (awaiting Human review)
Module id: `lifecycle` · Capability map: `spec/capability-map.md` (approved)
Builds on: Slice 1 + R1 Customers (`80fd566`)

## Objective

Replace the old "auto-archive after 30 days" idea with an **explicit** lifecycle:
when every garment is finished the consignment is **Ready for Pickup**; after
pickup the owner presses **Archive**; an **Undo** is available; archived work
lives on an **Archive** screen and can be **restored to the active board**.
There is **no timer and no background archiving**.

### User stories

1. As the owner, when all garments are finished I see the consignment is Ready,
   with the ready date recorded.
2. As the owner, I press **Archive** on a ready consignment after pickup; it
   leaves the active board and I can **Undo** for a few seconds.
3. As the owner, I open **Archive**, search by customer/date/text, and press
   **Restore to active** to bring a consignment back.
4. As the owner, if a piece is not actually done I can move it back to
   In Progress (existing drag) before archiving.

## Current behaviour

- `consignments.archived` exists; the active board filters `archived=false`.
- Ready is computed client-side (`isReady`); no persisted `ready_at`.
- No Archive button, no Archive screen, no restore/undo.
- No auto-archive code has ever shipped.

## New behaviour

### Schema (additive)

`consignments` gains:

| Field | Type | Rules |
|---|---|---|
| `ready_at` | date | set when all orders are FINISHED; cleared when not |
| `archived_at` | date | set on Archive; cleared on Restore/Undo |

Backfill: `archived_at` for existing archived rows (fallback `updated`);
`ready_at` for rows whose orders are all FINISHED (migration join or one-time
load fix). Additive migration only.

### Ready timestamp

- On every status transition, recompute `isReady`:
  - becomes ready → set `ready_at` (optimistic local + API).
  - ceases to be ready → clear `ready_at`.
- Display: row "Ready" stamp shows the ready date; drawer shows it.

### Archive / Undo / Restore

- **Archive** is available only when `isReady && !archived`.
  - Surfaces: the ready row CTA and the drawer header action. Label **Archive**.
  - Sets `archived=true`, `archived_at=now`; removes the row from the active
    board/KPIs; toast: `Archived <customer>.` with an **Undo** action.
  - **Undo** (≈8s) restores: `archived=false`, `archived_at=null`, row returns.
- **Restore to active** on the Archive screen: same as Undo, no time limit.
  Order statuses are unchanged (a fully-finished consignment is Ready again).
- No auto-archive, no scheduled hook, no 30-day rule.

### Archive screen

- Header link/tab **Archive** (with archived count) toggles board ↔ archive.
- Loads archived consignments lazily on open (pagination/perf in R2).
- Shows: customer, `#id`, batch deadline, piece count, ready date, archived date.
- Search/filter: free text (customer / id / garment title / notes) plus date
  range (deadline or archived) and a customer selector. Client-side for V1.
- Actions: **Open** (existing drawer, read-only until the `editing` module),
  **Restore to active**.
- Empty state: workshop voice ("The archive is empty — finished work lands here
  after you archive it.").

### Design / accessibility

TE catalogue language (mono labels, hairline rules, carbon/ink, 0 radius, both
themes), WCAG 2.2 AA (axe 0). Archive and Restore are keyboard accessible and
not colour-only. Toast **Undo** is a real button with an accessible name.

## Commands

```
Dev:    npm run dev
Build:  npm run build
Lint:   npm run lint
Test:   npm test
```

## Project structure

```
pb_migrations/                    → ready_at + archived_at + backfill
src/lib/api.js                    → archive/restore/listArchived/setReadyAt + mapping
src/lib/lifecycle.js              → ready/archive guards + timestamp helpers + tests
src/components/Toast.jsx          → optional action (Undo)
src/components/ConsignmentRow.jsx → Archive action on ready
src/components/DetailDrawer.jsx   → Archive action (ready, active)
src/components/ArchiveScreen.jsx  → list + search + restore
src/App.jsx                       → view state, archive/restore/undo wiring
```

## Code style

- Pure guards/helpers in `src/lib/lifecycle.js`; components render.
- Optimistic archive/restore with rollback + toast on failure.
- No raw hex; tokens only. No new dependencies.
- Never archive unless the readiness guard passes (also enforced in API helper).

## Testing strategy

- **Unit:** ready timestamp set/clear; archive guard (not ready → rejected);
  restore clears `archived_at`; archive filter.
- **API:** archive/restore/listArchived mapping; `ready_at` persistence.
- **Component:** ready row Archive action; Undo restores; Archive screen
  search/restore; archived rows absent from board/KPI; keyboard + axe.
- **Migration:** existing archived rows get `archived_at`; ready rows get
  `ready_at`; no data loss on temp PB.
- Gates: `npm test && npm run lint && npm run build`; axe 0 both themes.

## Boundaries

- **Always:** manual archive only; readiness guard; Undo/restore; additive
  migration; optimistic writes with rollback.
- **Ask first:** changing archive availability beyond Ready; destructive schema
  changes; adding a dependency.
- **Never:** auto-archive/timers; delete records on archive; block creation on
  lifecycle errors; commit `pb_data/` or secrets.

## Success criteria

1. All-finished consignments persist `ready_at`; moving an order back clears it.
2. Archive is offered only when Ready; archiving removes the row from the active
   board/KPIs and sets `archived_at`.
3. Undo returns an archived consignment to the active board.
4. Archive screen lists archived work, supports text + date/customer filtering,
   and restores records.
5. Restored consignments keep their order statuses (ready ones show Ready again).
6. No automatic/time-based archiving exists anywhere.
7. Gates green; axe 0 both themes; dark default preserved.

## Out of scope (Deferred)

- 30-day auto-archive / background jobs — **removed by Human**.
- Editing archived rows — `editing` module.
- Global search across active+archived — `search` module (R2).
- Pagination/virtualization of the archive list — `perf` (R2).
- Hard delete / permanent removal.
- Auth/roles for archiving.

## Open questions

1. **Restore semantics:** proposal is Restore → active board with order statuses
   unchanged. Do you also want a separate **Reopen** that sets all FINISHED
   orders back to IN_PROGRESS? (Recommended: no; drag statuses back manually.)
2. **Archive label:** proposal is a single **Archive** action on a Ready row with
   Undo. Keep "Mark Delivered" wording or just Archive?
3. **Undo window:** 8 seconds (proposal) enough?
