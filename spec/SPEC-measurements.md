# Spec: Measurements (Slice 2, R1) — V1

Status: **declined (WONTFIX)** — Human decision 2026-12-05: measurements stay
**free-form text** in the existing `CUSTOMER PROFILE` / `THIS CONSIGNMENT`
sections; nothing changes. The structured measurement model below is retained
for the record only and was never implemented.
Module id: `measurements` · Capability map: `spec/capability-map.md` (approved)
Builds on: Slice 1 + R1 Customers + R1 Lifecycle + R1 Editing (`8bd3f88`)

## Objective

Structured, searchable measurement records at three scopes —
**customer-persistent**, **consignment-specific**, and **per-order override** —
as flexible labelled entries (`label` / `value` / `unit`), not a fixed form.
This complements the existing free-text sections (which stay unchanged);
measurements become structured data so R2 search can match values.

### User stories

1. As the owner, I add labelled measurements (e.g. `Bust · 92 · cm`) to a
   customer's profile; every future consignment for that person starts with them.
2. As the owner, I add consignment-specific measurements without touching the
   customer profile.
3. As the owner, I override or add a measurement on one garment order.
4. As the owner, I edit/remove any entry; changes save optimistically and roll
   back on failure.

## Current behaviour

- No structured measurement model. The free-text `CUSTOMER PROFILE · REMEMBERED`
  and `THIS CONSIGNMENT` sections (customers module) hold everything, including
  measurements, as prose.
- No per-order measurement entry beyond stitching notes.

## New behaviour

### Schema (additive)

New `measurements` collection:

| Field | Type | Notes |
|---|---|---|
| `scope` | select | `customer` \| `consignment` \| `order` |
| `customerRecord` | relation | required when scope `customer` |
| `consignment` | relation | required when scope `consignment` |
| `order` | relation | required when scope `order` (implies the order's consignment) |
| `label` | text | required, trimmed, non-empty |
| `value` | text | required, trimmed, non-empty (free format — "36", "92.5", "S/M") |
| `unit` | text | optional free text with common suggestions (`cm`, `in`, `kg`, `g`) |
| `note` | text | optional one-line clarification |
| `position` | number | manual ordering per scope, 0..n |

Public rules match existing collections (LAN-trusted V1). Indexes: one per
scope relation + label.

### Snapshot semantics (consistent with customers)

- A customer's `scope=customer` entries are **copied into a new consignment** at
  creation as `scope=consignment` entries (same behaviour as `profileText`).
- Later profile edits affect future consignments only; an explicit
  **Apply profile measurements** control copies current profile entries into the
  open consignment (replacing its copied set, on demand).
- The existing free-text sections and their Remember/Apply controls are
  untouched and stay the prose layer.

### API

- `listMeasurements(scopeRefs)` — fetch entries for customer/consignment/order.
- `createMeasurement(scope, refs, { label, value, unit, note })` — appended at end.
- `updateMeasurement(id, patch)` — label/value/unit/note.
- `removeMeasurement(id)` — **delete** (a measurement row is not a garment;
  deletion is intentional and the entry is trivially re-addable — no detach).
- `reorderMeasurements(scopeId, orderedIds)` — persist positions.
- `applyProfileMeasurements(consignmentId)` — copy current customer entries.
- `createConsignment` extended to copy profile entries at creation.
- All helpers fixtures-safe; unique `requestKey`s on concurrent reads.

### Drawer UI

- **MEASUREMENTS** section in the detail drawer, three labelled groups:
  `CUSTOMER PROFILE` (read-mostly; entries copied from the profile),
  `THIS CONSIGNMENT`, and per-order rows inside edit mode (`OrderEditRow`
  gains a measurements affordance for `scope=order` entries).
- Each entry: mono `label`, value, unit chip, optional note; **Add entry** row
  with inline label/value/unit inputs; **Remove** per entry; **Move up / Move
  down** within a group (same pattern as garment reorder).
- **Apply profile measurements** action on the consignment group when a
  `customerRecord` exists (same eligibility as Apply profile text).
- Keyboard accessible; TE catalogue styling (mono labels, hairlines, 0 radius,
  tokens only); both themes; AA; no layout shift.
- Optimistic saves with snapshot rollback + error toast (App wiring, same
  pattern as editing).

## Commands

```
Dev:    npm run dev
Build:  npm run build
Lint:   npm run lint
Test:   npm test
```

## Project structure

```
pb_migrations/                        → measurements collection
src/lib/measurements.js               → validation + position/snapshot pure helpers + tests
src/lib/api.js                        → measurement CRUD/reorder/apply + create-copy
src/components/MeasurementList.jsx    → grouped entries + add/edit/remove/reorder
src/components/DetailDrawer.jsx       → MEASUREMENTS section
src/components/OrderEditRow.jsx       → per-order measurements affordance
src/App.jsx                           → optimistic handlers + create-copy wiring
scripts/verify-measurements-migration.mjs
```

## Code style

- Pure validation/position/snapshot helpers in `src/lib/measurements.js`.
- Components render; API owns persistence. No raw hex; tokens only.
- Optimistic saves with snapshot rollback; no new dependencies.

## Testing strategy

- **Unit:** validation (label/value required, trimmed), position math,
  snapshot copy/re-apply semantics.
- **API:** CRUD + reorder + apply + create-copy; fixtures-safe; requestKeys.
- **Component:** add/edit/remove/reorder entries, per-order entry, apply
  profile measurements, keyboard + axe (both themes).
- **Migration:** temp PB `--dir` up/down/up; no data loss; indexes created.
- Gates: `npm test && npm run lint && npm run build`; axe 0 both themes.

## Boundaries

- **Always:** additive migration; entries are label/value/unit (no fixed form);
  snapshot-at-creation + explicit Apply; optimistic save + rollback.
- **Ask first:** replacing the free-text sections with a form; measurement
  templates/presets; history/audit of entry changes.
- **Never:** delete consignments/orders when deleting an entry; write into the
  free-text sections from the structured model (they stay independent);
  commit `pb_data/` or secrets.

## Success criteria

1. Labelled entries can be added/edited/removed/reordered at all three scopes
   and persist after reload.
2. New consignments for a known customer start with that customer's profile
   entries copied.
3. **Apply profile measurements** refreshes the open consignment's copied set
   on demand.
4. Per-order entries are visible on the garment row and saved with it.
5. Validation blocks empty label/value; duplicate labels within a scope are
   allowed but flagged (warning, not block).
6. Failed saves roll back and toast; successful saves are optimistic.
7. The free-text sections continue to work exactly as before.
8. Gates green; axe 0 both themes; dark default preserved.

## Out of scope (Deferred)

- Measurement history/audit trail.
- Templates/presets per garment type (e.g. "Saree blouse set") — candidate V2.
- Search over measurement values — `search` module (R2).
- Photo/media changes — `media` module.
- Mobile/tablet layouts — R2.

## Open questions (recommended defaults)

1. **Coexistence:** structured measurements **complement** the existing
   free-text sections (recommended) vs replace them?
2. **Deletion:** deleting an entry is immediate **delete** (trivially
   re-addable, recommended) vs confirm dialog?
3. **Per-order entries in R1:** included (recommended, per map) vs defer to
   keep this module small?
4. **Units:** free text with suggestion chips (recommended) vs locked list?
