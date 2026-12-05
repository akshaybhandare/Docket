# Spec: Customers & Persistent Profile (Slice 2, R1) — V1

Status: **approved** (Human, 2026-12-05)
Module id: `customers` · Capability map: `spec/capability-map.md` (approved)
Builds on: `spec/SPEC-active-board.md` (Slice 1, shipped at `f3fae1d`)

## Objective

A consignment is **one person's order**. Today the customer exists only as a
free-text name on each consignment, so notes and measurements have to be retyped
for every repeat customer. This module introduces a first-class **customer
profile** and splits every consignment's notes/measurements into two clearly
separated **free-text** sections:

1. **Customer profile (persistent)** — remembered for that person and
   **auto-populated** when a new consignment is created for the same person.
2. **This consignment (specific)** — belongs to this order only and is never
   written back to the profile unless the user explicitly saves it.

**No measurement form.** Notes and measurements are free-form text, not
label/value/unit rows. Each section is a single free-text block.

Success: a repeat customer's profile appears automatically on the next
consignment; consignment-specific text never leaks into the profile.

### User stories

1. As the owner, when I type a returning customer's phone or name in the create
   modal, their remembered notes/measurements text appears automatically.
2. As the owner, I can edit the customer's persistent text and have it remembered
   for future consignments, without changing past consignments.
3. As the owner, I can write text that applies only to this consignment.
4. As the owner, I see both sections — clearly labelled — in the create modal and
   the detail drawer.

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
| `phone` | text | optional |
| `phoneKey` | text | indexed; digits only, empty when no phone |
| `nameKey` | text | indexed; lowercase, collapsed spaces |
| `profileText` | text | free-form persistent notes + measurements |
| `created` / `updated` | system | automatic |

**`consignments`** (additive)

| Field | Type | Purpose |
|---|---|---|
| `customerRecord` | relation → `customers` | the person this order belongs to |
| `customer` | text | **kept** as the denormalized display name (no rename/collision) |
| `profileText` | text | snapshot of the persistent text at creation |
| `consignmentText` | text | free-form text specific to this consignment |

Existing rows are backfilled: group by normalized customer name, create one
customer per group (empty profile text), set `customerRecord`, and snapshot the
empty profile text. The existing `customer` text field is deliberately retained
so the migration is additive and does not rename a live field.

### Identity matching

- Normalize phone to digits only (`phoneKey`); match on `phoneKey` when present.
- Otherwise match on `nameKey` (trim → lowercase → collapse whitespace).
- Zero matches → create a new customer on save.
- One match → auto-fill the persistent section.
- Multiple matches or a name collision with different phones → show a small
  picker; never silently merge or overwrite.
- Matching is a pure function in `src/lib/customers.js` with unit tests.

### UI

**Create consignment modal** gains a customer typeahead (by name or phone) and
two free-text sections:

- **CUSTOMER PROFILE · REMEMBERED** — the matched customer's remembered text.
  Read-only preview with an **Edit profile** action; for a new customer it is
  editable and saved to the new profile on submit.
- **THIS CONSIGNMENT** — free-text notes/measurements for this order only.

A clear `Remember for <name>` control writes changed profile text back to the
customer. It is opt-in; the default for an existing customer is "profile
unchanged".

**Detail drawer** shows the same two sections with the same labels. The profile
section is read-only until **Edit profile**; the consignment section is editable
by the `editing` module later. No measurement grid, no add-row controls — just
free text.

### Design

Follow `teenage-engineering-design.md`: mono uppercase section labels, hairline
rules, ink/carbon section header, 0 radius, no shadows; both themes; WCAG 2.2 AA
(axe 0). The two sections must be distinguishable by label **and** structure (not
colour alone). Text blocks are plain, generously sized, and line-wrapped.

## Commands

```
Dev:    npm run dev
Build:  npm run build
Lint:   npm run lint
Test:   npm test
```

## Project structure

```
pb_migrations/                       → additive schema + backfill migration
src/lib/customers.js                 → normalize/match/snapshot pure functions + tests
src/lib/api.js                       → customer CRUD + consignment link helpers
src/components/CustomerSections.jsx  → two-section free-text UI (view/edit)
src/components/CreateModal.jsx       → typeahead + auto-fill + remember toggle
src/components/DetailDrawer.jsx      → profile/consignment sections
src/test/                            → matched/new/ambiguous customer fixtures
```

## Code style

- Pure matching/normalization in `src/lib/customers.js`; components render.
- No raw hex in JSX; tokens/utilities only.
- Free-text values are trimmed on save; empty text is stored as `''`.
- Profile writes are explicit (`saveCustomerProfile`) — never a side effect of
  rendering or of a consignment save unless the Remember control is on.

## Testing strategy

- **Unit:** phone/name normalization, match precedence, ambiguous match, snapshot
  copy.
- **Component:** typeahead auto-fills profile text; consignment-specific edits do
  not appear in profile; Remember off leaves profile unchanged; duplicate-name
  picker; both sections render and are keyboard accessible.
- **Migration:** existing consignments link to backfilled customers; no data loss.
- Manual: create a second consignment for the same person and confirm the profile
  text auto-populates; change the profile and confirm the old consignment is
  unchanged until "apply".
- Gates: `npm test && npm run lint && npm run build`; axe 0 in both themes.

## Boundaries

- **Always:** additive PocketBase migration; preserve existing consignment data;
  pure logic in `src/lib/`; two-section labels in create + drawer; AA.
- **Ask first:** destructive migration/backfill changes; adding a dependency;
  changing the archive lifecycle (separate module).
- **Never:** auto-write consignment text to the profile; silently merge customer
  identities; introduce a measurement form/grid; commit `pb_data/` or secrets.

## Success criteria

1. `customers` collection exists and existing consignments are linked/backfilled
   without data loss.
2. Creating a consignment for an existing customer auto-populates their persistent
   free-text notes/measurements.
3. Editing the persistent profile updates future consignments; existing
   consignments keep their snapshot unless the user explicitly applies it.
4. Text entered in "This consignment" never changes the profile.
5. Create modal and drawer show both sections, labelled and keyboard accessible.
6. Repeat customers match by phone, then name; ambiguous matches prompt instead
   of merging.
7. No measurement form/grid exists; both sections are free-form text.
8. Gates green; axe 0 both themes; dark default preserved.

## Out of scope (Deferred)

- Global search across customer profiles — `search` module (R2).
- Archive lifecycle/buttons — `lifecycle` module.
- Photo captions/media — `media` module.
- Mobile/tablet layouts and PWA — R2.
- Order-level measurement overrides — handled as free text by `editing`.
- Auth/roles for editing profiles — deferred.

## Open questions

None blocking. Phone stays optional; profile edits affect future consignments
(with an explicit **Apply to this consignment** for existing ones); notes and
measurements are free text.
