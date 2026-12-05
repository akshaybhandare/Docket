# Missfits Boutique — Dashboard

Self-hosted consignment tracker for a bespoke stitching workshop. React + Vite + PocketBase.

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

## Specs & planning

- Spec: `spec/SPEC-active-board.md`
- Plan: `tasks/plan.md` · Tasks: `tasks/todo.md`
- Requirements: `requirement.md` · Visual reference: `atelier_flow_bespoke_stitching_tracker.html`
