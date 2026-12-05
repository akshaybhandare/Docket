# Spec: In-Place Editing (Slice 2, R1) — V1

Status: **approved** (Human, 2026-12-05 — all four open questions accepted with recommended defaults)
Module id: `editing` · Capability map: `spec/capability-map.md` (approved)
Builds on: Slice 1 + R1 Customers + R1 Lifecycle (`7ce4f16`)

## Objective

Make a consignment editable **in place** from the detail drawer — no
delete-and-recreate. The owner can edit the batch fields, add/remove/reorder
garment orders, and edit each garment. Archived records are editable too
(restore remains a separate action). Measurements and photo captions stay in
their own modules.

### User stories

1. As the owner, I open a consignment and press **Edit**; I change the customer,
   batch deadline, or consignment notes and save.
2. As the owner, I add a garment, remove one, or reorder them; the board reflects
   the new order.
3. As the owner, I edit a garment's title, status, deadline, or stitching notes.
4. As the owner, I can do this for an archived consignment before restoring it.

## Current behaviour

- Drawer is read-only except profile photo add/remove and profile edit/apply.
- No way to edit customer/deadline/notes, add/remove/reorder orders, or edit
  order title/status/deadline/notes (status only via board drag/arrows).
- Orders are sorted by `created`; no explicit position.

## New behaviour

### Schema (additive)

`orders` gains `position` (number, default `0`). Migration backfills positions
per consignment from `created` order. Every order list sorts by
`position, created` (board, drawer, archive detail).

### API

- `updateConsignment(id, patch)` — customer/phone resolution, batch deadline,
  `consignmentText`, `customerRecord`, `profileText` snapshot.
- `updateOrder(id, patch)` — title, note, status, deadline, position.
- `createOrderForConsignment(consignmentId, fields)` — appended at end.
- `removeOrderFromConsignment(id)` — **detach to unassigned** (recoverable), not
  permanent delete.
- `reorderOrders(consignmentId, orderedIds)` — persist positions.
- Order mapping/sorting changes in `listActiveConsignments` and
  `getConsignmentDetail`; fixtures-safe.

### Drawer edit mode

- Header **Edit** action on the open drawer. Edit mode changes the drawer to
  inputs; **Save** / **Cancel** actions.
- **Consignment fields:** customer (typeahead by name/phone, reusing the create
  modal matching), batch deadline, notes (`THIS CONSIGNMENT` text).
- **Orders:** each row gets title, status select, per-order deadline, stitching
  notes; **Move up / Move down**, **Remove**, and **Add garment**.
- **Save** validates: customer, batch deadline, at least one garment title.
  Optimistic local update, background API save, rollback + error toast on failure.
- **Cancel** discards; if dirty, confirm discard.
- Archived consignments can enter edit mode from the Archive screen; restore is
  still a separate action.
- Keyboard accessible; TE catalogue design (mono labels, hairlines, 0 radius),
  both themes, AA; no layout shift.

### Customer resolution (proposal)

The customer field uses the existing typeahead:
- Match by phone, then normalized name → reassign the consignment to that
  customer (`customerRecord` + `customer`), and refresh the profile snapshot.
- No match → create a new customer with the entered name/phone and link it.
- Editing the phone updates that customer's phone.
- The persistent profile text stays editable via the existing **Edit profile**
  control; consignment notes are separate.

## Commands

```
Dev:    npm run dev
Build:  npm run build
Lint:   npm run lint
Test:   npm test
```

## Project structure

```
pb_migrations/                    → orders.position + backfill
src/lib/api.js                    → update/create/remove/reorder helpers + sorting
src/lib/editing.js                → validation + reorder/position pure helpers + tests
src/components/DetailDrawer.jsx   → edit mode, fields, save/cancel
src/components/OrderEditRow.jsx   → per-garment edit row (or inline in drawer)
src/App.jsx                       → optimistic edit save/rollback wiring
```

## Code style

- Pure validation/reorder/position helpers in `src/lib/editing.js`.
- Components render; API owns persistence. No raw hex; tokens only.
- Optimistic saves with a snapshot rollback; no new dependencies.

## Testing strategy

- **Unit:** validation (customer/deadline/≥1 title), reorder/position math,
  detach-vs-delete guard.
- **API:** update consignment/order, create/remove/reorder, sorted mapping,
  fixtures-safe.
- **Component:** enter/exit edit, field edits, add/remove/reorder, save/cancel,
  dirty confirm, validation, archived edit, keyboard + axe.
- **Migration:** existing orders get stable positions; lists stay in historical
  order; no data loss on temp PB.
- Gates: `npm test && npm run lint && npm run build`; axe 0 both themes.

## Boundaries

- **Always:** in-place edit (no recreate), optimistic save + rollback, additive
  migration, archived records editable.
- **Ask first:** permanent delete of orders, changing customer identity semantics,
  new dependencies.
- **Never:** delete an order without confirmation; write measurements/captions
  (separate modules); commit `pb_data/` or secrets.

## Success criteria

1. Consignment customer, batch deadline, and notes are editable and persist.
2. Orders can be added, removed (detached to unassigned), and reordered; the
   new order is stable after reload and matches the board.
3. Order title, status, deadline, and notes are editable and persist.
4. Validation blocks empty customer/deadline/all-empty titles.
5. Failed saves roll back and toast; successful saves are optimistic.
6. Archived consignments can be edited before restore.
7. Order lists use persisted `position`; existing data is backfilled.
8. Gates green; axe 0 both themes; dark default preserved.

## Out of scope (Deferred)

- Measurements (customer/consignment/order) — `measurements` module.
- Photo captions/delete/lightbox — `media` module.
- Global search — `search` (R2).
- Permanent order deletion / bulk edit.
- Mobile/tablet layouts and PWA — R2.
- Auth/roles.

## Open questions (resolved 2026-12-05, Human approved recommended defaults)

1. **Remove order:** **detach to the unassigned strip** (recoverable, no
   confirmation needed; permanent delete stays out of scope).
2. **Customer edit:** **typeahead reassign/create** via the existing matching
   (phone → normalized name); no inline cross-consignment rename.
3. **Reorder UI:** **Move up / Move down buttons** (accessible; no drag handles).
4. **Edit archived:** **yes** — archived consignments are editable from the
   Archive screen; restore remains a separate action.
