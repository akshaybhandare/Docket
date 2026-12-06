<p align="center">
  <img src="docs/img/docket-mark.png" width="88" height="88" alt="Docket stages mark">
</p>

<h1 align="center">Docket</h1>

<p align="center"><strong>The work board — track any job from order to done.</strong></p>

<p align="center">
  Self-hosted, single-container, instant, and installable. A calm work board for
  workshops, makers, and boutiques who would rather be making than updating a
  spreadsheet.
</p>

<p align="center">
  <a href="https://github.com/akshaybhandare/Docket/actions/workflows/docker.yml">
    <img src="https://github.com/akshaybhandare/Docket/actions/workflows/docker.yml/badge.svg?branch=main" alt="Build and Publish Docker Image">
  </a>
  <a href="#development">
    <img src="https://img.shields.io/badge/tests-505%20passing-brightgreen" alt="505 tests passing">
  </a>
  <a href="https://github.com/akshaybhandare/Docket/pkgs/container/docket">
    <img src="https://img.shields.io/badge/ghcr.io-docket%3Av1.0.0-2496ED?logo=docker&logoColor=white" alt="ghcr.io/akshaybhandare/docket:v1.0.0">
  </a>
  <a href="https://raw.githubusercontent.com/akshaybhandare/unraid-slip/main/templates/docket.xml">
    <img src="https://img.shields.io/badge/Unraid-Community%20App-f15a2c" alt="Unraid Community App">
  </a>
  <a href="https://github.com/akshaybhandare/Docket/issues">
    <img src="https://img.shields.io/badge/PRs-welcome-brightgreen.svg" alt="PRs welcome">
  </a>
</p>

## The board

One screen. Every job, every stage, every deadline.

<p align="center">
  <img src="docs/img/board-dark.png" alt="Docket board in dark mode: consignment rows across Yet to Start, In Progress, and Finished lanes">
</p>

<details>
<summary><strong>More screens</strong> — light theme, detail drawer, ⌘K search, phone, offline</summary>

| Light theme | Detail drawer |
| --- | --- |
| <img src="docs/img/board-light.png" alt="Docket board in light mode"> | <img src="docs/img/drawer-dark.png" alt="Docket detail drawer with a photo and caption"> |

| ⌘K search | Phone | Offline shell |
| --- | --- | --- |
| <img src="docs/img/palette-dark.png" alt="Docket command palette searching for blouse"> | <img src="docs/img/phone-dark.png" alt="Docket on a 390px phone screen"> | <img src="docs/img/offline-dark.png" alt="Docket showing the offline badge"> |

</details>

## Features

- ✅ **Swimlane board** — drag a garment between Yet to Start, In Progress, and
  Finished. On phones, 44px prev/next arrows do the same without drag.
- ✅ **Edit in place** — customer, deadline, notes, garment titles, statuses,
  deadlines, and order of pieces. Optimistic saves roll back and tell you when
  something fails.
- ✅ **Manual archive + Undo** — archive a ready batch, get an 8-second Undo, and
  restore it later from the Archive screen. No auto-archive, ever.
- ✅ **Customer memory** — persistent profiles match by phone or name, auto-fill
  the notes and measurements you already know, and keep a separate note for this
  consignment.
- ✅ **Photos that fit the work** — camera capture, clipboard paste,
  drag-and-drop, client-side compression, captions, thumbnails, and a full-screen
  lightbox.
- ✅ **⌘K global search** — customers, consignments, garments, notes, and archived
  jobs, with highlighted matches and deep links straight to the record.
- ✅ **Installable PWA** — add Docket to your home screen. The app shell loads
  offline, shows an offline badge, and keeps data network-only so you never act
  on stale records.
- ✅ **Live on two devices** — scoped PocketBase realtime keeps the open board or
  archive in sync without a reload. Your own edits don't flicker.
- ✅ **Dark + light** — a teenage-engineering-inspired industrial catalogue theme,
  switchable instantly and remembered across reloads.
- ✅ **One tiny container** — PocketBase serves the API, admin dashboard, and
  built React UI from one image. SQLite, photos, and settings live in `/pb_data`.

## Why Docket

- **One tiny container.** PocketBase is the database, API, admin dashboard, and
  static host. No Postgres, Redis, Node server, or reverse proxy is required for
  a single workshop.
- **Instant and offline-capable.** The board loads summaries, overlays are lazy,
  writes are optimistic, and the PWA shell opens without a network round trip.
- **Your data in one folder.** A mounted `/pb_data` volume holds the SQLite
  database, uploaded photos, and settings. Back it up by copying one directory.

## Quick start

### Unraid (one click)

1. Open **Apps** in Unraid (Community Applications).
2. Search for **Docket** and install the template.
3. Set **AppData** to `/mnt/user/appdata/docket` (mounted at `/pb_data`).
4. Open the WebUI on port **8090**. Migrations run automatically on first start.

Template: [`unraid-slip/templates/docket.xml`](https://raw.githubusercontent.com/akshaybhandare/unraid-slip/main/templates/docket.xml)

### Docker

```bash
docker run -d \
  --name docket \
  --restart unless-stopped \
  -p 8090:8090 \
  -v docket-data:/pb_data \
  ghcr.io/akshaybhandare/docket:v1.0.0
```

Or with Compose:

```yaml
services:
  docket:
    image: ghcr.io/akshaybhandare/docket:v1.0.0
    container_name: docket
    restart: unless-stopped
    ports:
      - "8090:8090"
    volumes:
      - ./pb_data:/pb_data
```

```bash
docker compose up -d
```

Open <http://localhost:8090>. On first run, create the PocketBase superuser at
<http://localhost:8090/_/>.

**What is in the image**

- Multi-arch `linux/amd64` + `linux/arm64`, built by
  [`.github/workflows/docker.yml`](.github/workflows/docker.yml) and published to
  GHCR. Pin `:v1.0.0`, or use `:latest` to follow the default branch.
- PocketBase v0.40.6 serves the built React UI from `pb_public/` and applies
  `pb_migrations/` automatically on startup.
- The frontend is built with `VITE_POCKETBASE_URL=/`, so the UI talks to the same
  origin as the PocketBase API.
- The container is intended for a trusted LAN by default; see
  [Security (V1)](#security-v1).

### From source

Requires **Node.js 22+** and the **PocketBase v0.40.6** binary for your platform
at the repo root.

```bash
git clone https://github.com/akshaybhandare/Docket.git
cd Docket
npm ci
cp .env.example .env.local

# apply the schema, then serve the API + dashboard at :8090
./pocketbase migrate up
./pocketbase serve

# in another terminal — Vite dev server at :5173
npm run dev

# optional: demo workshop data (only runs on an empty board)
npm run seed
```

The example env points at <http://127.0.0.1:8090>. Open the PocketBase dashboard
at <http://127.0.0.1:8090/_/> to create your first superuser. Run the app without
PocketBase by leaving `VITE_POCKETBASE_URL` empty to explore fixture data.

## Install on your phone

Docket is a PWA. On **Android / desktop Chrome or Edge**, use the Install button
in the address bar (or the browser menu → *Install Docket*). On **iOS Safari**,
tap **Share → Add to Home Screen**. HTTPS is required outside `localhost`.

Once installed it opens standalone, caches the app shell, and shows an offline
badge when the server is unreachable. Data stays network-only — Docket never
pretends a stale write succeeded.

## Security (V1)

- Collection API rules are **fully open** (public list/view/create/update/delete). This is a deliberate V1 tradeoff for a single-user app on a **trusted LAN only**.
- **Before exposing the app beyond your LAN** (Tailscale, port-forward, public internet): restrict `updateRule`/`deleteRule` (and ideally `createRule`), add PocketBase auth, or front the API with an authenticating proxy. Do not enable Tailscale exposure while delete rules are open.
- Never commit `.env` or expose PocketBase admin credentials to the frontend.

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

At v1.0.0 the measured build is **100.6 KB** initial JS, **10.2 KB** CSS, and
nine lazy chunks of **≤ 6.9 KB** each. `scripts/check-bundles.mjs` reads
`dist/assets/`, treats the JS/CSS referenced by `dist/index.html` as initial,
treats every other bundle as a lazy chunk, gzip-sizes them with `zlib`, prints a
per-asset table, and exits `1` on any breach. CI/gates run both commands.

## Development

Full setup, PocketBase, and seed instructions live in
[From source](#from-source). Day-to-day commands:

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server (fixtures when `VITE_POCKETBASE_URL` is empty) |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Preview the production build |
| `npm run lint` | ESLint |
| `npm test` | Vitest, single run (`npm run test:watch` to watch) |
| `npm run check:budgets` | Gzip bundle budgets after a build |

## Specs & planning

- **Capability map:** [`spec/capability-map.md`](spec/capability-map.md)
- **Shipped specs:** [`SPEC-active-board`](spec/SPEC-active-board.md) ·
  [`SPEC-customers`](spec/SPEC-customers.md) ·
  [`SPEC-lifecycle`](spec/SPEC-lifecycle.md) ·
  [`SPEC-editing`](spec/SPEC-editing.md) ·
  [`SPEC-media`](spec/SPEC-media.md) ·
  [`SPEC-search`](spec/SPEC-search.md) ·
  [`SPEC-responsive`](spec/SPEC-responsive.md) ·
  [`SPEC-pwa`](spec/SPEC-pwa.md) · [`SPEC-perf`](spec/SPEC-perf.md)
- **Declined:** [`SPEC-measurements`](spec/SPEC-measurements.md) — free-form text
  stayed as-is; no structured measurement model was built.
- **Plan & tasks:** [`tasks/plan.md`](tasks/plan.md) ·
  [`tasks/todo.md`](tasks/todo.md)
- **Handover:** [`HANDOVER.md`](HANDOVER.md)
- **Requirements:** [`requirement.md`](requirement.md)
- **Design source:** [`teenage-engineering-design.md`](teenage-engineering-design.md)

---

<p align="center">
  <sub>Built with React, Vite, PocketBase — designed as an industrial catalogue, not a SaaS dashboard.</sub>
</p>
