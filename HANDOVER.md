# StitchTracker — Handover

**Created:** 2026-12-05 (second handover)
**Repository:** `/Users/akshaybhandare/tools/StitchTracker`
**HEAD at handover:** `b54ded3` (`docs(slice-2): propose responsive spec`)
**Working tree:** clean except this file (new content, uncommitted).
**Live processes:** app `http://localhost:5173`, PocketBase `http://127.0.0.1:8090`.

---

## 1. Where we are exactly (TL;DR)

- **R1 Workshop Essentials is COMPLETE and Human-approved:**
  Customers · Lifecycle · Editing · Media. Measurements was **declined
  (WONTFIX)** — they stay free-form text in the existing sections; nothing
  was built or changed for them.
- **R2 Search is COMPLETE and Human-approved** (⌘K/Ctrl+K palette, grouped
  highlighted results, deep-links into drawer / archive detail / create
  prefill / garment row highlight).
- **Next module is `responsive`.** Spec written and **awaiting Human approval**
  at `spec/SPEC-responsive.md`. No responsive code started.
- After responsive: **`pwa`**, then **`perf`** — R2 closes after those two.
- **Gates:** **400/400 tests** (39 files), lint clean, build pass.
- **Data (live PB):** 7 consignments, 16 orders, 7 customers, 1 archived
  (Ayesha Rahman — kept from review testing), 0 `order_photos` rows.
- **Migrations on live `pb_data`:** customers, lifecycle (`ready_at`/
  `archived_at`), editing (`orders.position` + backfill), media
  (`order_photos` collection + backfill — 0 rows since no photos on live data).
  PB was restarted after each application.

### Last bit of conversation

> Human: "approve" → R1 Media signed off; **R1 closed**.
> Human: "approve" → R2 Search signed off; `responsive` spec proposed.
> Human: "Write handover document" → this file.

---

## 2. Project status

### Slice / module matrix

| Area | Status | Evidence / notes |
|---|---|---|
| Slice 1 — Active board (Tasks 1–12) | **Complete, Human-approved** | `spec/SPEC-active-board.md`; Task 12 PASS. |
| Light theme v2 / TE catalogue | **Complete, Human-approved** | `f3fae1d`; axe 0 both themes. |
| R1 Customers (C1–C6) | **Complete, Human-approved** | 58/58 checks; free-text sections; O-10 verified. |
| R1 Lifecycle (L1–L8) | **Complete, Human-approved** | Archive when Ready + 8s Undo + Archive screen; no auto-archive. |
| R1 Editing (E1–E6) | **Complete, Human-approved** | Drawer edit mode, add/detach/reorder orders, `orders.position`, optimistic rollback. 293→350-era verified; axe 0; live reorder smoke. |
| R1 Measurements | **DECLINED (WONTFIX)** | Human: free-form text stays as-is. `spec/SPEC-measurements.md` marked declined; never implemented. |
| R1 Media (P1–P6) | **Complete, Human-approved** | `order_photos` captions, camera capture + clipboard paste, client-side compression (1.5 MB/1600px/q0.85), lightbox. Verified incl. live delete=file+row repro 29/29. |
| R2 Search (S1–S4) | **Complete, Human-approved** | ⌘K palette; client-side matching; deep-links; axe 0 light+dark; live smoke read-only PASS. |
| R2 Responsive | **Spec proposed — awaiting approval** | `spec/SPEC-responsive.md`; no code. |
| R2 PWA | Not started | Installable manifest/SW/app shell; targets iOS Safari, Android Chrome, desktop Chrome/Edge. |
| R2 Perf | Not started | Pagination/virtualization, lazy chunks, scoped realtime, budgets. |
| Auth | Deferred | LAN/Tailscale-trusted V1. |

### Current gates

```
npm test        → 400 passed (39 files)
npm run lint    → clean
npm run build   → pass
```

Axe evidence (latest modules): 0 violations light + dark for editing, media,
search. Artifacts under `review-artifacts/` (gitignored): `slice2/editing/`,
`slice2/media/`, `slice2/search/`, `theme/`, `smoke/`.

### Live data and services

- App: `http://localhost:5173` (Vite, live PocketBase mode).
- PB: `http://127.0.0.1:8090` (dashboard `/_/`). Restarted after each migration.
- Collections: `consignments` (7, 1 archived), `orders` (16, all with
  `position`), `customers` (7), `order_photos` (0 rows), `customers` profiles
  via `customerRecord`.
- The archive screen keeps Ayesha Rahman archived — that came from review
  testing and was left in place deliberately.

---

## 3. Recent commit trail (since first handover `3713263`)

```
b54ded3 docs(slice-2): propose responsive spec
54f512b docs(board): search closed with Human sign-off; responsive next
540af39 docs(board): O-14B search verified; R2 search awaits Human
b4c971e docs(O-14B): record search verification commit
befbf2c docs(S4): search verification evidence
f0b0c82 feat(S3): search palette wiring and deep-links
4af203f docs(O-14A): mark search foundation FIXED
a5cede2 feat(S2): search palette component
9e390dd feat(S1): search matcher and grouping helpers
a8dc40a docs(search): approve SPEC-search; record S1-S4 plan/tasks
1aea249 docs(board): R1 workshop essentials closed; start R2 search
096eaa4 docs(slice-2): propose search spec
481205d docs(board): measurements declined; media next
03e3b38 docs(board): close R1 editing with Human sign-off
8bd3f88 docs(board): O-12B/R-035 verified; R1 editing awaits Human
072ac5c docs(board): O-12B re-fixed + R-035 focus trap
0130e23 fix(O-13B)… / 5e6d2f0 / 55569b0 — editing reopen fixes + R-035 focus wrap
b2f0d23 feat(E5): order edit rows (add/detach/reorder)
dea0b90 feat(E4): drawer edit mode
be4c0c3 feat(E3): editing api helpers · 7a66d7d feat(E2) · b6603f1 feat(E1)
9c64786 dd19886 5f3bd53 — media spec + plan, measurements spec (declined)
36a1e2c docs(board): O-13A media foundation FIXED
3c5f98c feat(P3): photo metadata api · 434f4b6 feat(P2) · a85307a feat(P1)
0470e6b feat(P4): camera capture + clipboard paste + compression
df772cf feat(P5): photo captions + lightbox
09b48fb fix(O-13B): wire photo delete to order_photos rows
```

(Exact grouping is approximate — `git log --oneline` is authoritative.)

---

## 4. What to do next

1. **Approve `spec/SPEC-responsive.md`** (four open decisions):
   - Tablet lanes → 2-column card grid inside each lane (recommended).
   - Touch status → prev/next arrows on each garment card (recommended).
   - Phone drawer → slide-up sheet (recommended).
   - KPI strip on phone → 2×2 grid (recommended).
2. **Write responsive plan + tasks**, then implement in slices
   (CSS-first; touch arrows; full-screen drawer; sheet modals) with reviewer
   gates: pixel-diff ≥1024 must be clean, axe 0 at 320/1440 both themes.
3. **Then `pwa` spec** (installable manifest, service worker + app-shell cache,
   offline/update states, install affordance; data network-first).
4. **Then `perf`** (budgets enforced through the whole R2, verified last:
   summary-only board, lazy chunks, archive/search pagination +
   virtualization, scoped realtime).
5. **Human eyeball/sign-off at each module checkpoint** (same rhythm).
6. **Ops:**
   - Restart PocketBase after applying new migrations (`./pocketbase migrate up`
     then restart `./pocketbase serve --http=127.0.0.1:8090`). It only applies
     migrations at startup.
   - PB did **not** cascade consignment→order deletes during review cleanup —
     delete children explicitly when cleaning live data.
   - Do not run `npm run seed` on a non-empty board. Do not confuse live
     `:8090`/`:5173` with old temp servers (5174–5202) or the fixtures dev
     server reviewers use on `:5190`.
   - Live PB now includes: customers, lifecycle, editing (`orders.position`),
     and `order_photos` migrations. Verify scripts (`scripts/verify-*.mjs`)
     always run on throwaway `--dir`s — repo `pb_data/` is never touched by
     them.

---

## 5. What is pending

### Blocking / active
- Human approval of `spec/SPEC-responsive.md`.
- Responsive implementation (plan/tasks not written yet).

### Module backlog (approved map)
- `pwa` — installable manifest/service worker/app shell; data network-first.
- `perf` — lazy chunks, virtualization, scoped realtime, budgets.

### Known issues / notes
- **R-034 (FYI):** `scripts/seed.mjs` ignores `.env`; export
  `VITE_POCKETBASE_URL` explicitly if the URL differs.
- **PB restart required after new migrations** (startup-only application).
- **Do not archive automatically** — explicitly removed by the Human.
- **Auth/multi-user remains deferred** (LAN/Tailscale trusted).
- **Compression is best-effort:** >1.5 MB → max 1600 px JPEG 0.85; failure
  falls back to the original file.
- **Edit-phone field starts blank** (list API does not expose stored customer
  phone); a non-empty phone updates the matched customer, blank preserves it.
- **R2 search is client-side** over loaded data; PB-backed queries/
  virtualization belong to the `perf` module.
- Reviewers run a fixtures dev server on `:5190` (`VITE_POCKETBASE_URL=`) for
  visual/axe passes; leave it stopped or kill it when done.

---

## 6. Conversation summary (since first handover)

1. **R1 Editing** — spec approved with all four defaults (detach-to-unassigned,
   typeahead reassign, Move up/down, archived editable). E1–E3 data foundation
   (position migration + helpers + API) verified; E4/E5 drawer edit mode +
   order rows verified after one reopen cycle (light-theme Cancel contrast
   fixed with band-aware tokens; drawer Tab focus wrap fixed as R-035).
   Human approved.
2. **Measurements** — Human declined the structured model: "I want measurement
   to be a freeform text input area… It's as it is." Module closed WONTFIX;
   spec marked declined; R2 search indexes the free-text sections instead.
3. **R1 Media** — spec approved (files stay on `orders.photos` + `order_photos`
   metadata; 1.5 MB/1600 px/q0.85; single-click delete; order-scope lightbox).
   P1–P3 verified; P4/P5 (camera/paste/compression, captions, lightbox)
   verified after one reopen cycle (delete now removes file + metadata row —
   proven live 29/29; band-aware header actions). Human approved.
4. **R1 closed**; **R2 Search** — spec approved (client-side matching, latest-
   consignment deep-link, row highlight, captions included). S1/S2 verified;
   S3/S4 wiring verified with live read-only smoke + axe 0 both themes.
   Human approved.
5. **Responsive spec proposed** — this handover.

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

# Migration verification (throwaway PB, never touches pb_data)
node scripts/verify-customers-migration.mjs
node scripts/verify-lifecycle-migration.mjs
node scripts/verify-editing-migration.mjs
node scripts/verify-orderphotos-migration.mjs

# Fixtures dev server for visual/axe review passes (kill when done)
VITE_POCKETBASE_URL= npm run dev -- --port 5190

# Seed (only on an empty board)
npm run seed
```

**Key docs**
- `AGENTS.md` — agent/skill rules.
- `co-ordination.md` — live board/orders/message log (append-only).
- `master_review.md` — findings + evidence + review log.
- `spec/capability-map.md` — Slice 2 module map (approved).
- `spec/SPEC-*.md` — module specs (editing/media/search approved;
  responsive proposed; measurements declined).
- `tasks/plan.md`, `tasks/todo.md` — plans + task state.
- `teenage-engineering-design.md` — light-theme design source.
- `HANDOVER.md` (first version) — Slice 1 → R1 Customers/Lifecycle context.
- `README.md` — setup/startup.

---

## 8. Addendum (2026-12-05, post-handover)

- **Product renamed to "Docket"** (Human-approved; trade-agnostic — no
  stitching vocabulary). Mark: "stages" favicon (charcoal tile, ivory baseline
  + ticks + solid square). Applied @ `b28c197`: brand default `DOCKET`
  (user-renameable), title, tagline "The Work Board", KPI "Docket ledger",
  README, package name `docket`. Verified: 404 tests, lint, build; axe-safe;
  old `missfits.brandName` key intentionally not migrated. GitHub repo renamed to `Docket` (was
  named `StitchTracker`).
- **GitHub repo renamed:** `akshaybhandare/StitchTracker` → **`akshaybhandare/Docket`**
  (https://github.com/akshaybhandare/Docket). Local `origin` updated to the new
  URL; old links redirect automatically.

---

## 9. Slice 2 complete (2026-12-06)

**The full Slice 2 capability map is delivered and Human-signed off.**

| Release | Modules |
|---|---|
| **R1 Workshop essentials** ✅ | Customers · Lifecycle · Editing · Media (Measurements — WONTFIX, free-form text stays) |
| **R2 Find & field** ✅ | Search (⌘K palette) · Responsive (phone-only) · PWA (installable, offline shell, scoped realtime) · Perf (CI budgets, lazy chunks, archive paging, realtime) |

**Final state:** 505 tests / 51 files · lint clean · build pass · bundle budgets PASS
(initial JS 100.6 KB gzip / CSS 10.2 KB / 9 lazy chunks ≤ 6.9 KB) · axe 0 both
themes across all modules · dark default preserved · Unraid one-click deploy
live (`ghcr.io/akshaybhandare/docket`, public).

**Deferred by design (open for future work):** auth/multi-user (LAN/Tailscale
trusted V1), tablet-specific layouts (removed from scope), offline write queue,
measurement templates, virtualization (revisit only if jank at ≥500 rows),
native install on iOS is manual (A2HS).

**Live services:** app http://localhost:5173 · PB http://127.0.0.1:8090 (all
7 migrations applied). GitHub: https://github.com/akshaybhandare/Docket
(private→public, GHCR public). Unraid CA template:
`raw.githubusercontent.com/akshaybhandare/unraid-slip/main/templates/docket.xml`.
