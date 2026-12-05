# Docket

The work board — track any job from order to done.

Self-hosted consignment tracker. React + Vite + PocketBase.

## Current status (Slice 1)

Working today:

- Active swimlane board (drag status, filters, collapse, KPIs, ready glow) against live PocketBase data
- Create consignment (multi-order modal) · create standalone order · attach unassigned orders
- Reference-photo drag-and-drop upload, board thumbnails + photo counts
- Detail drawer (click a row) with lazy load, photo preview, add/remove photos
- Light / dark theme toggle (persisted; dark is the default) — light follows the
  teenage engineering industrial-catalogue brief
- Editable header brand (click to rename), demo banner when PocketBase isn't configured

Not yet (later slices): archive/ready-delivery flow, global search, editing existing records, measurements, mobile layouts, PWA, auth.

## Setup

```bash
cp .env.example .env.local   # set VITE_POCKETBASE_URL=http://127.0.0.1:8090
npm install
```

## PocketBase

The PocketBase binary lives in the repo root (gitignored, macOS arm64, v0.40.6).

```bash
./pocketbase migrate up      # apply pb_migrations/ (first run creates pb_data/)
./pocketbase serve           # serves REST API + dashboard at http://127.0.0.1:8090
                             # (serve also auto-applies pending migrations)
```

- Data lives in `pb_data/` (gitignored). Collections: `consignments`, `orders`.
- Open the dashboard at `http://127.0.0.1:8090/_/` to create your first superuser.
- Seed demo workshop data (only runs on an empty board): `npm run seed`

### Live PocketBase smoke (before sign-off)

With `./pocketbase serve` running and `VITE_POCKETBASE_URL` set (R-023):

1. Create a consignment with 2 orders and a photo → it appears on the board with
   a thumbnail + photo count.
2. Drag an order to the next lane → reload; the status persisted.
3. Create a standalone order → attach it to the consignment → reload; it stays.
4. Open the row drawer → add a photo, then remove one → reload; both persisted.
5. Toggle light/dark → reload; the chosen theme persisted.

## Security (V1)

- Collection API rules are **fully open** (public list/view/create/update/delete). This is a deliberate V1 tradeoff for a single-user app on a **trusted LAN only**.
- **Before exposing the app beyond your LAN** (Tailscale, port-forward, public internet): restrict `updateRule`/`deleteRule` (and ideally `createRule`), add PocketBase auth, or front the API with an authenticating proxy. Do not enable Tailscale exposure while delete rules are open.
- Never commit `.env` or expose PocketBase admin credentials to the frontend.

## Development

```bash
npm run dev        # start Vite dev server
npm run build      # production build
npm run preview    # preview production build
npm run lint       # eslint
npm test           # vitest (watch: npm run test:watch)
```

## Performance budgets

The approved R2 budgets (`spec/SPEC-perf.md`) are enforced after a production
build — `npm run build` stays fast, so the gate runs as a separate step:

```bash
npm run build && npm run check:budgets
```

| Budget | Target (gzip) |
| --- | --- |
| Initial JS | ≤ 250 KB |
| Initial CSS | ≤ 40 KB |
| Each lazy chunk | ≤ 150 KB |

`scripts/check-bundles.mjs` reads `dist/assets/`, treats the JS/CSS referenced
by `dist/index.html` as initial, treats every other bundle as a lazy chunk,
gzip-sizes them with `zlib`, prints a per-asset table, and exits `1` on any
breach. CI/gates run both commands.

## Docker / Unraid

Docket ships as a **single container**: PocketBase serves the built React UI from
`pb_public/` and applies `pb_migrations/` automatically on startup.

- **Image:** `ghcr.io/akshaybhandare/docket:latest` (multi-arch amd64 + arm64,
  built and published by `.github/workflows/docker.yml`)
- **Port:** `8090` (WebUI at `http://<host>:8090`)
- **Volume:** `/pb_data` — PocketBase database, uploaded photos, settings
- **Migrations:** applied automatically when the container starts; no manual
  `migrate up` step
- **Frontend:** built with `VITE_POCKETBASE_URL=/` so the UI talks to the same
  origin as the PocketBase API

Run locally with Docker Compose (data lands in `./pb_data-unraid/`):

```bash
docker compose up -d --build
# open http://localhost:8090
```

On Unraid, install from Community Applications (template: `docket`) or add the
container manually and map the AppData path to `/mnt/user/appdata/docket:/pb_data`.
The container is intended for a trusted LAN; see [Security (V1)](#security-v1).

## Specs & planning

- Spec: `spec/SPEC-active-board.md`
- Plan: `tasks/plan.md` · Tasks: `tasks/todo.md`
- Requirements: `requirement.md` · Visual reference: `atelier_flow_bespoke_stitching_tracker.html`
