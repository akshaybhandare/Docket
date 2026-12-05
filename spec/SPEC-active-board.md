# Spec: Active Board (Slice 1) — V1

## Objective

Build the first usable slice of StitchTracker: a **desktop active board** for a bespoke stitching workshop, running self-hosted on the owner's PC over LAN.

**Naming (mid-build update):** the app is `missfits-boutique-dashboard`; the header brand reads `MISSFITS BOUTIQUE` and is user-editable inline (click to rename, persisted to `localStorage` under `missfits.brandName`). "Atelier Flow" survives only as the reference HTML's filename and internal CSS class names (`atelier-bg`, `ease-atelier`).

The board is the daily driver. The owner opens it, sees every active consignment as a swimlane row, drags orders between `YET_TO_START → IN_PROGRESS → FINISHED`, and gets an immediate read on what's overdue, due soon, and ready for pickup. Creation is fast: a consignment with multiple orders in one modal, or standalone orders attached to a consignment later. Every order carries a description and reference photos, reviewable in a detail drawer.

Visual and interaction parity with `atelier_flow_bespoke_stitching_tracker.html` — the HTML is the design source of truth, not a wireframe.

### Craft bar (non-negotiable)

This project is judged on feel, not feature count. Decisions follow the reference design's taste, not generic dashboard conventions:

- **Snappy by construction** — optimistic status drags (instant DOM response, background sync), no spinner-gated interactions, no layout shift on load, transitions match the HTML's timing curves (`180ms cubic-bezier(0.22, 1, 0.36, 1)`).
- **One visual system** — port the HTML's design tokens verbatim (colors, fonts, hairline borders, stitch divider, ambient atelier background, custom scrollbars). No default Tailwind blues, no stock component-library look, no emoji icons — lucide icons only where the HTML uses them.
- **Interaction craft** — keyboard focus rings that match the dark theme, drag ghosts that feel physical, hover states that reveal affordances without noise, toasts that confirm without interrupting, empty states written in the workshop's voice (not "No data").
- **Convenience first** — when two choices are equal, pick the one requiring fewer clicks/keystrokes. Creation modal remembers nothing it doesn't need; board opens instantly with cached summaries.
- **Design skill is mandatory** — every UI/UX decision (layout, typography, palette, motion, component treatment) is made under the `frontend-design` skill (installed globally: `frontend-design@claude-plugins-official`, invoke its `frontend-design` skill before designing or reviewing any interface work). It is the check against templated, generic output; the reference HTML supplies the tokens and composition, the skill supplies the critique and craft process.

### User stories

1. As the workshop owner, I open the app and immediately see all active consignments sorted by urgency (overdue first, ready-for-pickup grouped last).
2. As the owner, I create a consignment with customer, deadline, and N orders (title, notes, optional per-order deadline) in one modal.
3. As the owner, I create a standalone order and attach it to an existing consignment.
4. As the owner, I drag an order card between status lanes and see the change reflected instantly (optimistic), with progress counts and ready-state updating live.
5. As the owner, I click a consignment row to open a detail drawer showing all orders, their photos, and descriptions — loading full detail only on open.
6. As the owner, I drag-and-drop reference photos onto an order (in creation and in the drawer) and see thumbnails on the board card.
7. As the owner, I filter the board by all / due soon / overdue / ready, and collapse rows I don't need.

## Tech Stack

- **Frontend:** React 18 + Vite (restore foundation from commit `f6457f3`), JSX
- **Styling:** Tailwind CSS installed as a PostCSS tool (not the CDN script), configured with the reference HTML's `tailwind.config` tokens; Google Fonts loaded via `<link>` (Cormorant Garamond, Plus Jakarta Sans, JetBrains Mono)
- **Icons:** lucide-react
- **Backend:** PocketBase (self-hosted, separate process), `pocketbase` JS SDK
- **State:** React state + lightweight data layer (`src/lib/`) — no Redux/React Query for this slice; realtime via PocketBase `subscribe` on relevant collections
- **DnD:** native HTML5 drag-and-drop (matches the reference HTML's implementation; no DnD library)

### Assumptions (confirmed by interview)

1. Restore the deleted scaffold from git `HEAD` as the starting point.
2. No auth for V1 — open to LAN clients.
3. Collections: `consignments` (customer, deadline, archived) and `orders` (title, note, status, deadline, consignment relation, photos as file attachments).
4. Tailwind proper install; port HTML design tokens as the theme.
5. Originals stored in PocketBase; board thumbnails via PocketBase `_thumb` URLs. Client-side compression deferred.
6. No seed data — authored empty state.
7. Standalone-order creation + attach flow is designed minimally (no HTML reference for it).

## Commands

```
Dev:        npm run dev
Build:      npm run build
Preview:    npm run preview
Lint:       npm run lint
Test:       npm test
Test watch: npm run test
```

Lint/test scripts are added to `package.json` during scaffold restore if missing (ESLint + Vitest). PocketBase runs as a separate local process (`./pocketbase serve`), not started by npm scripts.

## Project Structure

```
spec/                  → Specs (this file)
tasks/                 → plan.md, todo.md (later phases)
src/
  main.jsx             → Entry
  App.jsx              → Shell: header, board, drawer mount
  index.css            → Tailwind entry + base layer (fonts, scrollbars, tokens)
  lib/
    pocketbase.js      → PB client (exists; extend)
    api.js             → Typed-ish data functions: list/create/update
    status.js          → Status constants, stats computation, sort/filter logic
    dates.js           → Deadline countdown helpers (ported from HTML)
  components/
    Board.jsx          → Swimlane rows container, filters, sort
    ConsignmentRow.jsx → Row: summary, progress, lanes, drop zones
    OrderCard.jsx      → Draggable card (title, note preview, thumb, counts)
    CreateModal.jsx    → Consignment creation (multi-order rows)
    AttachOrderModal.jsx → Standalone order create/attach (minimal, designed)
    DetailDrawer.jsx   → Right-side drawer: orders, photos, descriptions
    DropZone.jsx       → Drag-drop photo target (creation + drawer)
    Toast.jsx          → Toast notifications
    EmptyState.jsx     → Workshop-voice empty board
e2e/                   → Deferred (V2)
```

## Code Style

One example — components read like this:

```jsx
// ConsignmentRow.jsx
export function ConsignmentRow({ consignment, stats, onDropOrder }) {
  return (
    <section
      className="rounded-2xl bg-charcoal/85 border hairline"
      data-ready={stats.isReady || undefined}
    >
      {/* summary → progress → three status lanes with drop zones */}
    </section>
  );
}
```

Conventions:

- Function components, named exports, one component per file
- Design tokens only from the Tailwind config — no ad-hoc hex values in JSX
- Business logic (stats, sort, date math) lives in `src/lib/`, never inside components; components render, libs decide
- Statuses are the string union `'YET_TO_START' | 'IN_PROGRESS' | 'FINISHED'`, defined once in `src/lib/status.js`
- Dates: ISO `yyyy-mm-dd` strings end-to-end; helpers in `src/lib/dates.js`

## Testing Strategy

- **Framework:** Vitest + @testing-library/react
- **Unit (`src/lib/**/*.test.js`):** stats computation (ready/overdue/due-soon), sort order, date countdowns, status transitions — these are the board's brain and pure functions
- **Component (`src/components/**/*.test.jsx`):** creation modal validation, drawer renders orders/photos from fixture data, drag-and-drop handler wiring (simulate `dragStart`/`drop` events)
- **Manual verification (every task):** side-by-side against the reference HTML — same tokens, same spacing, same motion
- Coverage expectation: all `src/lib/` logic covered; components covered at the interaction level above

## Boundaries

- **Always:** Run tests before considering a task done; match reference HTML visually (side-by-side check); invoke the `frontend-design` skill before any UI/UX design or review work; keep business logic in `src/lib/`; optimistic updates for status changes; verify in `npm run build` passes.
- **Ask first:** New dependencies (anything beyond restored scaffold + tailwind + vitest + testing-library); PocketBase collection schema changes after first migration; deviating from the HTML's design tokens or layout.
- **Never:** Commit secrets or `.env`; commit the PocketBase `pb_data/` database; leave failing tests behind; add features from requirement.md that aren't in this spec (search, archive, editing suite, mobile, measurements).

## Success Criteria

1. `npm run dev` starts the app; empty board shows a workshop-voice empty state with a working "Create Consignment" action.
2. Create Consignment modal matches the HTML (customer, deadline, multi-order rows with title/notes/per-order deadline, deadline warning, validation) and persists to PocketBase.
3. Standalone order can be created and attached to an existing consignment; it appears in that consignment's row.
4. Board renders all active consignments with HTML-parity: stats header, filter pills (all/due soon/overdue/ready), sort (overdue first, ready last), collapse, progress bars, countdown badges, Ready-for-Pickup glow + CTA.
5. Dragging an order between lanes updates status instantly in the UI and persists to PocketBase; progress/ready state recompute live; toast fires on ready.
6. Clicking a consignment opens the detail drawer: orders with titles, statuses, notes, photos; full data loads only on open (lazy).
7. Photos can be drag-dropped onto an order in the creation modal and in the drawer; board card shows a primary thumbnail + photo count.
8. Design matches the reference HTML side-by-side: tokens, typography, hairlines, ambient background, scrollbars, transitions, toasts.
9. `npm test` and `npm run build` both pass.
10. Feels instant: status drag has zero perceived latency; board load renders cached/summary data without spinner-blocking.

## Out of Scope (Deferred)

- Mobile/tablet layouts (floor cards, full-screen drawer) — later slice; desktop-only now
- PWA installability — later slice
- Global search (⌘K) — later slice
- Archive screen, auto-archive after 30 days, ready_at/delivered_at lifecycle — later slice (note: `archived` field exists in schema but no UI)
- Editing/deletion of consignments and orders (status changes excepted) — later slice
- Photo captions, photo delete UI, lightbox — later slice (drawer shows thumbnails/opens basic full view only if trivial)
- Measurements — later slice
- Client-side image compression pipeline — perf slice
- Pagination/virtualization, debounced search, subscription scoping — perf slice (board must be correct first; N is small for a single workshop early on)
- Auth — later (LAN-trusted for V1)
- Seed/demo data — never (empty state is real)

## Open Questions

1. **Drawer photo viewing:** In the drawer, does clicking a photo need a full-screen lightbox in V1, or is a larger inline/preview acceptable? (Lightbox is listed in deferred; confirming that a simple enlarged view or deferred lightbox both satisfy V1.)
2. **Attach-order UX:** For standalone orders, is the flow "create order with a consignment dropdown" (one modal) or "create order unassigned, then attach from the row"? (Guess: one modal with an optional consignment picker — fewer clicks.)
3. **PocketBase setup:** Do you already have PocketBase running locally, or should the plan include downloading/scaffolding it (binary + initial collections migration)?
