# Spec: Customers & Persistent Profile (Slice 2, R1) — V1

Status: **proposed** (awaiting Human review)
Module id: `customers` · Capability map: `spec/capability-map.md` (approved)
Builds on: `spec/SPEC-active-board.md` (Slice 1, shipped at `f3fae1d`)

## Objective

A consignment is **one person's order**. Today the customer exists only as a
free-text name on each consignment, so notes and measurements have to be retyped
for every repeat customer. This module introduces a first-class **customer
profile** and splits every consignment's notes/measurements into two clearly
separated sections:

1. **Customer profile (persistent)** — remembered for that person and
   **auto-populated** when a new consignment is created for the same person.
2. **This consignment (specific)** — belongs to this order only and is never
   written back to the profile unless the user explicitly saves it.

Success: a repeat customer's profile appears automatically on the next
consignment; consignment-specific changes never leak into the profile.

### User stories

1. As the owner, when I type a returning customer's phone or name in the create
   modal, their remembered notes and measurements appear automatically.
2. As the owner, I can edit the customer's persistent notes/measurements and have
   them remembered for future consignments, without changing past consignments.
3. As the owner, I can add notes/measurements that apply only to this consignment.
4. As the owner, I can see both sections — clearly labelled — in the create modal
   and the detail drawer.

## Current behaviour

- `consignments.customer` is a free-text name; no phone.
- No customer entity, no persistent notes/measurements.
- Orders carry `note`; consignments carry no notes/measurements.
- Existing records must remain valid after the migration.

## New behaviour

### Data model (PocketBase, additive)

**`customers`** (new collection)

| Field | Type | Rules |
|---|---|---|
| `name` | text | required, trimmed |
| `phone` | text | optional; normalized digits stored in `phoneKey` |
| `phoneKey` | text | indexed; digits only, empty when no phone |
| `nameKey` | text | indexed; lowercase, collapsed spaces |
| `notes` | text | persistent profile notes |
| `measurements` | json | array of `{ label, value, unit }` |
| `created` / `updated` | system | automatic |

**`consignments`** (additive)

| Field | Type | Purpose |
|---|---|---|
| `customer` | relation → `customers` | the person this order belongs to |
| `customerName` | text | denormalized display name (existing `customer` text is migrated here) |
| `profileNotes` | text | snapshot of persistent notes at creation |
| `profileMeasurements` | json | snapshot of persistent measurements at creation |
| `consignmentNotes` | text | this-order notes |
| `consignmentMeasurements` | json | this-order measurements |

Existing rows are backfilled: group by normalized customer name, create one
customer per group (phone if present in old data, otherwise empty), link the
consignment, and snapshot the profile fields as empty.

### Identity matching

- Normalize phone to digits only (`phoneKey`); match on `phoneKey` when present.
- Otherwise match on `nameKey` (trim → lowercase → collapse whitespace).
- Zero matches → create a new customer on save.
- One match → auto-fill profile.
- Multiple matches or a name collision with different phones → show a small
  picker; never silently merge or overwrite.
- Matching is a pure function in `src/lib/customers.js` with unit tests.

### UI

**Create consignment modal** gains a customer typeahead (by name or phone) and
two sections under it:

- **Customer profile · remembered** — read-only preview of the matched
  customer's notes/measurements, with an **Edit profile** action. For a new
  customer the fields are editable and saved to the new profile on submit.
- **This consignment** — editable notes and measurement entries; saved only to
  the consignment.

A clear `Remember for <name>` control writes new/changed profile values back to
the customer. It is opt-in; the default for an existing customer is "profile
unchanged".

**Detail drawer** shows the same two sections with the same labels. The profile
section is read-only until **Edit profile**; the consignment section is editable
by the `editing` module later.

**Measurements editor** is a compact repeatable row:
`[label] [value] [unit] [remove]` + **Add measurement**. Empty rows are dropped.
Units are free text (`cm`, `in`, `—`). This supports standard garment fields and
free-form extras without a fixed schema.

### Design

Follow `teenage-engineering-design.md`: mono uppercase section labels, hairline
rules, carbon profile header or ink rule, 0 radius, no shadows; both themes;
WCAG 2.2 AA (axe 0). The two sections must be distinguishable by label **and**
structure (not colour alone).

## Commands

```
Dev:    npm run dev
Build:  npm run build
Lint:   npm run lint
Test:   npm test
```

## Project structure

```
pb_migrations/            → additive schema + backfill migration
src/lib/customers.js      → normalize/match/snapshot pure functions + tests
src/lib/api.js            → customer CRUD + consignment link helpers
src/components/CustomerProfile.jsx   → two-section profile UI + measurement rows
src/components/CreateModal.jsx       → typeahead + auto-fill + remember toggle
src/components/DetailDrawer.jsx      → profile/consignment sections
src/test/                 → fixtures for matched/new/ambiguous customers
```

## Code style

- Pure matching/normalization in `src/lib/customers.js`; components render.
- No raw hex in JSX; tokens/utilities only.
- Measurement rows are controlled inputs with stable keys; empty rows are
  discarded before save.
- Profile writes are explicit (`saveCustomerProfile`) — never a side effect of
  rendering or of a consignment save unless the Remember control is on.

## Testing strategy

- **Unit:** phone/name normalization, match precedence, ambiguous match, snapshot
  copy, empty-row filtering.
- **Component:** typeahead auto-fills profile; consignment-specific edits do not
  appear in profile; Remember off leaves profile unchanged; duplicate-name picker.
- **Migration:** existing consignments link to backfilled customers; no data loss.
- Manual: create a second consignment for the same person and confirm notes/
  measurements auto-populate; change the profile and confirm the old consignment
  is unchanged until "apply".
- Gates: `npm test && npm run lint && npm run build`; axe 0 in both themes.

## Boundaries

- **Always:** additive PocketBase migration; preserve existing consignment data;
  pure logic in `src/lib/`; two-section labels in create + drawer; AA.
- **Ask first:** destructive migration/backfill changes; adding a dependency;
  changing the archive lifecycle (separate module).
- **Never:** auto-write consignment-specific values to the profile; silently merge
  customer identities; commit `pb_data/` or secrets; ship without backfill tests.

## Success criteria

1. `customers` collection exists and existing consignments are linked/backfilled
   without data loss.
2. Creating a consignment for an existing customer auto-populates their persistent
   notes and measurements.
3. Editing the persistent profile updates future consignments; existing
   consignments keep their snapshot unless the user explicitly applies it.
4. Notes/measurements entered in "This consignment" never change the profile.
5. Create modal and drawer show both sections, labelled and keyboard accessible.
6. Repeat customers match by phone, then name; ambiguous matches prompt instead
   of merging.
7. Measurement rows support label/value/unit, add/remove, empty-row cleanup.
8. Gates green; axe 0 both themes; dark default preserved.

## Out of scope (Deferred)

- Global/search across customer profiles — `search` module (R2).
- Archive lifecycle/buttons — `lifecycle` module.
- Photo captions/media — `media` module.
- Mobile/tablet layouts and PWA — R2.
- Order-level measurement overrides — `measurements` module.
- Auth/roles for editing profiles — deferred.

## Open questions

1. **Phone optional?** Proposal: yes; name matching covers walk-ins. Confirm.
2. **Profile edit scope:** editing the profile changes future consignments only;
   an explicit **Apply to this consignment** copies current values into an
   existing consignment. Confirm or prefer live-linked profiles.
3. **Measurement units:** free text (`cm`/`in`/`—`) vs a fixed unit selector.
   Proposal: free text for V1.
