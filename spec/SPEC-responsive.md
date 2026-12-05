# Spec: Responsive (Slice 2, R2) — V1

Status: **proposed** (awaiting Human review)
Module id: `responsive` · Capability map: `spec/capability-map.md` (approved)
Builds on: R1 complete + R2 Search (`54f512b`)

## Objective

Make the whole workshop usable on **phone and tablet** — floor-card layout,
full-screen drawer, touch controls for status changes — with **zero desktop
regression** at 1440. Targets: 320 / 768 / 1024 / 1440 (capability-map PWA
phones/tablets: iOS Safari, Android Chrome).

### User stories

1. As the owner on my phone, I open the board and see consignments as stacked
   floor cards I can scroll, with lane grouping intact.
2. As the owner on touch, I change a garment's status with buttons — no drag
   required.
3. As the owner on my phone, I tap a consignment and the drawer takes the full
   screen; everything (edit, photos, captions, lightbox, search palette) is
   reachable one-handed.
4. As the owner at my desk, nothing changes — desktop is pixel-equivalent.

## Current behaviour

- Desktop-first fixed layout: multi-column swimlanes (270px cards), fixed-width
  drawer side panel, header + KPI strip sized for wide screens.
- Status changes are drag-only on the board (plus edit-mode status select and
  keyboard paths). Native HTML5 drag does not work on touch.
- Search palette, modals, and lightbox are desktop-sized; usable but cramped on
  phones.

## New behaviour

### Breakpoints (Tailwind defaults)

| Width | Layout |
|---|---|
| `<768` (phone) | Single-column stacked floor cards; full-screen drawer; bottom-safe padded modals; KPI strip wraps to 2×2; header condenses (brand + search + theme) |
| `768–1023` (tablet) | Two-column card grid; drawer slides over as a wide sheet; drag optional (buttons present) |
| `1024–1439` | Current desktop layout (unchanged) |
| `≥1440` | Current desktop layout — **pixel-equivalent, no regression** |

### Board / floor cards

- Swimlanes collapse to vertically stacked cards on phone; on tablet a
  two-column grid inside each lane (or lanes as collapsible sections — see
  open questions).
- Lane grouping and order stay identical to desktop (READY lane rules,
  overdue-first ordering, counts).
- **Touch status control:** each order card on `<1024` shows compact
  prev/next status arrow buttons (same status graph as drag; optimistic +
  toast + ready/archive behavior identical). Drag remains available where the
  platform supports it; no behavior removal on desktop.
- Cards remain 0-radius, flat, hairline tokens; tap targets ≥44×44 px.

### Drawer → full-screen sheet

- `<1024`: drawer renders as a full-screen sheet (slide-up on phone, slide-in
  on tablet) with a sticky header (close + primary actions); content scrolls;
  focus trap unchanged; Escape/backdrop still close (phone: close button is
  primary path).
- All drawer features work one-handed: edit mode, per-garment rows
  (Move up/down/Remove), photos/captions/lightbox, customer sections,
  measurements free-text, Archive/Restore.
- Desktop drawer geometry unchanged at `≥1024`.

### Modals, palette, lightbox

- Create/attach/order modals become full-width sheets on `<768` with the same
  validation/flow; garment rows stack vertically.
- Search palette: full-width sheet on phone (results list scrollable, same
  keyboard behavior); deep-links unchanged.
- Lightbox: full-screen already; controls (prev/next/close) sized ≥44 px on
  touch.

### Accessibility / no-regression constraints

- No desktop (`≥1024`) visual change: pixel-diff vs current HEAD at 1440 must
  be clean for board/row/drawer/modals (both themes).
- Keyboard paths unchanged; axe 0 both themes at mobile and desktop viewports.
- No new dependencies; tokens only; no raw hex; motion respects reduced-motion.

## Commands

```
Dev:    npm run dev
Build:  npm run build
Lint:   npm run lint
Test:   npm test
```

## Project structure

```
tailwind.config.js / src/index.css   → responsive tokens/utilities (if needed)
src/components/Board.jsx             → responsive lane/card layout
src/components/ConsignmentRow.jsx    → phone/tablet card variant + touch status arrows
src/components/OrderCard.jsx         → touch status arrows
src/components/DetailDrawer.jsx      → full-screen sheet below lg
src/components/CreateModal.jsx etc.  → sheet modals below md
src/components/SearchPalette.jsx     → phone sheet variant
src/App.jsx                          → (minimal) responsive state if required
```

## Code style

- CSS-first (media/breakpoint classes) over JS viewport state; JS state only
  where behavior differs (e.g. touch status buttons are present but desktop
  drag unchanged).
- Tokens only; no new deps; both themes; dark default preserved.

## Testing strategy

- **Unit/component:** touch status arrows advance status per the status graph;
  responsive class assertions where meaningful (jsdom has no layout — keep
  assertions on markup/props, visual proof via screenshots).
- **App:** no regression in existing flows (drag still works on desktop,
  keyboard paths, optimistic saves).
- **Visual:** Playwright/CDP screenshots at 320 / 768 / 1024 / 1440, both
  themes — board, card, drawer, create modal, palette, lightbox; pixel-diff
  1440 vs pre-change HEAD must be clean.
- **Axe:** 0 violations at mobile (320/375) and desktop (1440), both themes.
- Gates: `npm test && npm run lint && npm run build`.

## Boundaries

- **Always:** no desktop regression; touch alternative for every drag-only
  action; 44 px touch targets; keyboard + AA preserved.
- **Ask first:** changing desktop layout tokens; reordering information on
  mobile vs desktop; bottom navigation patterns.
- **Never:** remove drag on desktop; commit `pb_data/` or secrets.

## Success criteria

1. At 320 and 375 the board is a single-column stack of floor cards with all
   information reachable and no horizontal scroll.
2. At 768 the layout uses two columns; at 1024 and 1440 the desktop layout is
   unchanged (pixel-diff clean, both themes).
3. Touch status arrows change garment status optimistically with the same
   toast/ready/archive behavior as drag.
4. Drawer is a full-screen sheet below 1024 with all features reachable;
   desktop drawer unchanged.
5. Create modal, attach/order modals, search palette, and lightbox are usable
   at 320 with ≥44 px touch targets.
6. Axe 0 at mobile and desktop viewports, both themes; keyboard paths intact.
7. Gates green; dark default preserved.

## Out of scope (Deferred)

- PWA installability/offline — `pwa` module (next).
- Performance budgets/pagination — `perf` module.
- Native app wrappers, device APIs (camera app switching is already handled).
- Landscape-specific layouts (portrait-first; landscape reuses the nearest
  breakpoint).

## Open questions (recommended defaults)

1. **Tablet lanes:** two-column card grid **inside** each lane (recommended,
   keeps lane grouping) vs lanes as collapsible accordion sections?
2. **Touch status control:** compact prev/next arrows on every order card
   (recommended) vs swipe gestures?
3. **Phone drawer transition:** slide-up sheet (recommended) vs fade?
4. **KPI strip on phone:** 2×2 grid with all four readouts (recommended) vs
   horizontally scrollable strip?
