# Spec: Global Search (Slice 2, R2) — V1

Status: **proposed** (awaiting Human review)
Module id: `search` · Capability map: `spec/capability-map.md` (approved)
Builds on: R1 complete — Customers · Lifecycle · Editing · Media (`1aea249`)

## Objective

One header search field + **⌘K / Ctrl+K** palette that finds anything from the
keyboard: customers (name/phone), consignments (code, customer, free-text
notes), and garments (title, stitching notes, photo captions) across **active
and archived** data. Grouped, highlighted, deep-linking results. Measurements
remain free-form text (Human decision 2026-12-05) — the search indexes those
text sections, not a structured model.

### User stories

1. As the owner, I press ⌘K and type "rhea" — her consignments (active and
   archived) and her customer entry appear, grouped, with matches highlighted.
2. As the owner, I search a garment title ("blouse") and jump straight to that
   garment's consignment drawer.
3. As the owner, I search a note fragment ("zari") and find the consignment
   whose notes mention it.
4. As the owner, I navigate results entirely by keyboard and Enter opens the
   record; Escape closes.

## Current behaviour

- No global search. Finding anything means visually scanning the board and
  Archive screen (which has local text/customer/date filters only while open).

## New behaviour

### Trigger + palette

- Header search input (existing header area) and **⌘K / Ctrl+K** both open a
  command-palette dialog (`role="dialog"`, `aria-modal`, labelled; focus
  trapped via the shared hook; focus restored on close).
- Palette layout: search input on top, grouped results below —
  **CUSTOMERS**, **CONSIGNMENTS**, **GARMENTS** — each group capped at 8
  entries with a "Show all N" expansion (full pagination is the `perf`
  module's job).
- Empty query: show recent/first-page entities (same groups, deterministic
  order — active first, then by recency).
- No results: workshop-voice empty state.

### Search sources (V1, client-side over loaded data)

| Group | Fields searched |
|---|---|
| Customers | name, phone (normalized + raw) |
| Consignments | code/id, customer name, `profileText`, `consignmentText` — active **and** archived |
| Garments | order title, order note, **photo captions** — matched to their parent consignment |

- Client-side matching over the already-loaded active list, customer records,
  and the archived list (lazily fetched on first palette open if not loaded —
  reuse the lifecycle fetch). Case-insensitive substring matching on
  normalized text (same normalization used by customers/phone matching).
- Debounce: live re-filter is cheap (client-side), but input processing uses a
  **200 ms** debounce; the one-time archived fetch is not re-triggered.
- Scaling note: this stays instant for workshop-sized data; PB-backed queries
  and virtualization are explicitly deferred to the `perf` module (R2).

### Highlight + deep-link

- Matched substrings highlighted (token-based `<mark>`-style treatment, both
  themes, AA).
- **Customer** result → opens that customer's most recent consignment drawer;
  if the customer has no consignments, opens the create modal with that
  customer preselected.
- **Consignment** result → opens the drawer (active) or the archive detail
  (archived; restore still separate).
- **Garment** result → opens the parent consignment's drawer with the garment
  row visually highlighted (temporary outline, auto-clears).
- Keyboard: ↑/↓ move through groups and items (announced via aria-live group
  labels), Enter selects, Escape closes, Tab wraps within the palette.

### Accessibility

- Palette is keyboard-complete; visible focus; `aria-activedescendant` pattern
  for the result list.
- Both themes AA; axe 0; dark default preserved; TE catalogue styling (mono
  labels, hairlines, 0 radius, tokens only).
- Screen-reader announcement: "N results in M groups" on query settle.

## Commands

```
Dev:    npm run dev
Build:  npm run build
Lint:   npm run lint
Test:   npm test
```

## Project structure

```
src/lib/search.js             → normalization + matcher + grouping pure helpers + tests
src/components/SearchPalette.jsx → dialog + grouped results + keyboard nav
src/components/Board.jsx / header → search affordance + deep-link plumbing
src/App.jsx                   → open/close state, deep-link handlers, lazy archive fetch
tests: src/lib/search.test.js, SearchPalette.test.jsx, App.search.test.jsx
```

## Code style

- Pure matching/grouping/highlight helpers in `src/lib/search.js`.
- Components render; no new dependencies; tokens only; no raw hex.
- Deep-links reuse existing drawer/archive/open-modal state — no new fetches
  beyond the one-time archived list.

## Testing strategy

- **Unit:** normalization, substring matching (multi-token), grouping, caps,
  highlight ranges, deep-link target resolution (customer w/o consignments →
  create modal).
- **Component:** open/close via ⌘K + header, grouped rendering, highlight,
  keyboard nav (arrows/Enter/Escape/Tab), caps + "Show all", empty state,
  dialog a11y + focus trap/restore.
- **App:** deep-link behaviors (active drawer, archive detail, garment
  highlight, create-modal prefill), lazy archive fetch on first open,
  200 ms debounce (fake timers).
- Gates: `npm test && npm run lint && npm run build`; axe 0 both themes
  (palette open, results, empty state); dark default preserved.

## Boundaries

- **Always:** ⌘K + header entry, grouped results, highlight, deep-link,
  active+archived coverage, keyboard-complete, AA.
- **Ask first:** PB-backed/full-text index, search-as-you-type network calls,
  search over photo file names, ranking/weights beyond group order.
- **Never:** mutate data from the palette; commit `pb_data/` or secrets.

## Success criteria

1. ⌘K / Ctrl+K and the header search open the palette; Escape closes; focus is
   trapped and restored.
2. Customers match by name and phone; consignments match by code, customer,
   and both free-text sections; garments match by title, notes, and photo
   captions.
3. Archived consignments appear and deep-link to the archive detail.
4. Results are grouped (Customers/Consignments/Garments) with highlighted
   matches and an 8-per-group cap with "Show all".
5. Keyboard navigation reaches every result; Enter deep-links correctly
   (drawer / archive detail / create-modal prefill / garment highlight).
6. 200 ms debounce on input processing; palette feels instant.
7. Both themes AA (axe 0); dark default preserved; TE styling intact.
8. Gates green.

## Out of scope (Deferred)

- PB full-text index / search API, virtualization, full pagination — `perf`
  module (R2, later in the sequence).
- Ranking/weights, fuzzy matching, typo tolerance.
- Search across photo file names or media metadata beyond captions.
- Mobile layout of the palette — `responsive` module (R2).

## Open questions (recommended defaults)

1. **Match strategy:** client-side substring over loaded data (recommended V1)
   vs PB queries per keystroke?
2. **Customer deep-link:** most recent consignment drawer, fallback to create
   modal preselect (recommended) vs always create-modal?
3. **Garment deep-link:** parent drawer + temporary row highlight
   (recommended) vs plain drawer open?
4. **Photo captions:** included as garment-result source (recommended) vs
   deferred?
