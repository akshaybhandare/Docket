# Spec: PWA (Slice 2, R2) — V1

Status: **approved** (Human, 2026-12-05 — all four open questions accepted with recommended defaults)
Module id: `pwa` · Capability map: `spec/capability-map.md` (approved)
Builds on: R1 + R2 Search + R2 Responsive (`6c0d0b1`) · Product: **Docket**

## Objective

Make Docket **installable** on the workshop's own devices — iOS Safari, Android
Chrome, desktop Chrome/Edge (capability-map targets) — with an app-shell cache
so it opens instantly and keeps working read-only without a network. Live data
stays **network-first** (no offline write queue in this slice).

### User stories

1. As the owner, I install Docket from Chrome's install affordance (or iOS
   "Add to Home Screen") and it opens full-screen with its own icon — no
   browser chrome.
2. As the owner, when the workshop Wi-Fi drops, Docket still opens from the
   cached shell and shows my last-loaded board with an offline badge; actions
   that need the network say so instead of failing silently.
3. As the owner, when a new build ships, I get an unobtrusive "Update
   available — Reload" toast; nothing breaks mid-session.

## Current behaviour

- Standard web app: full reload every time, no offline capability, no install
  story. Icons: single SVG favicon. Theme-color metas exist (dark `#0C0C0F` /
  light `#F6F8F7` pre-hydration sync already built in Slice 1).

## New behaviour

### Web app manifest (additive)

`public/manifest.webmanifest`:

| Field | Value |
|---|---|
| `name` | `Docket` |
| `short_name` | `Docket` |
| `description` | The work board — track any job from order to done. |
| `start_url` | `/` |
| `scope` | `/` |
| `display` | `standalone` |
| `orientation` | `portrait` (primary; landscape inherits) |
| `theme_color` | `#0C0C0F` (dark default) |
| `background_color` | `#0C0C0F` |
| `icons` | stages-mark PNGs: 192, 512, and 512 `maskable` |

- `<link rel="manifest">` + `apple-touch-icon` (180px PNG) + `meta
  apple-mobile-web-app-*` for iOS standalone.
- Icons are generated from the existing stages mark (SVG → PNG via a small
  Playwright-screenshot script in `scripts/`; **no new runtime dependencies**).

### Service worker (zero-dependency, hand-rolled)

`public/sw.js`, registered in `main.jsx` only in production builds
(`import.meta.env.PROD`); **disabled in dev**.

- **App shell, cache-first w/ revalidate:** same-origin static assets (hashed
  Vite outputs: JS/CSS/fonts/images). Cache fills on first use; stale entries
  revalidate in the background.
- **Navigations:** network-first with cached-shell fallback (offline → serve
  the cached `index.html` shell).
- **Data: network-only** for `/api/*` (PocketBase) — never cached, never
  served from cache. Realtime (SSE) is untouched.
- **Cross-origin** (fonts CDN, PocketBase file URLs): pass-through, never
  cached (file URLs already carry PocketBase cache headers).
- Versioned cache name (`docket-shell-v1`); on `activate`, old versions purge.
- Size guard: cache entry cap (e.g. 60 entries, LRU-trim) to avoid unbounded
  growth.

### Update + offline states

- **Update:** SW `updatefound` → small toast "Update available — Reload"
  (existing Toast component + action button; user-initiated reload applies the
  new shell). No auto-reload mid-session.
- **Offline:** when a navigation/prefetch fails while cached shell exists, a
  persistent slim badge appears ("Offline — showing last loaded data");
  dismisses automatically on reconnect (`navigator.onLine` + event listeners).
- Failed API writes while offline behave exactly as today's error toasts
  (optimistic rollback already exists) — no new queue.

### Install affordance

- `beforeinstallprompt` captured; when available, a small **Install** button
  appears in the header (token-styled, aria-labelled); click → native install
  prompt; dismisses permanently for the session after either outcome.
- iOS: no prompt exists — the manual Add-to-Home-Screen path works via the
  meta tags; the Install button simply doesn't render there.

### Accessibility / no-regression constraints

- No visual change to the app at either viewport beyond the (conditional)
  Install button and toasts/badge states (both themeable, AA, axe 0).
- Desktop pixel-diff at 1440/768 with no install event and online = clean.
- Keyboard complete: Install button, Reload toast action, badge (non-blocking,
  `role=status`).

## Commands

```
Dev:    npm run dev         (SW disabled)
Build:  npm run build       (SW + manifest active)
Preview: npm run preview    (verify SW behavior locally)
Lint:   npm run lint
Test:   npm test
```

## Project structure

```
public/manifest.webmanifest       → new
public/sw.js                      → new (hand-rolled, zero-dep)
public/icons/docket-{192,512,512-maskable,180}.png → generated from stages mark
scripts/generate-icons.mjs        → SVG → PNG (Playwright screenshot, dev-only)
src/main.jsx                      → register SW (PROD only) + update/offline wiring
src/lib/pwa.js                    → SW registration/update/offline helpers + tests
src/components/OfflineBadge.jsx   → slim status badge (new)
src/components/Toast.jsx          → reused for update toast (no change expected)
index.html                        → manifest/apple-touch links
```

## Code style

- PWA logic (registration, update detection, offline detection) in
  `src/lib/pwa.js` as small pure/testable functions; components render.
- Zero new runtime dependencies; scripts may use dev-only tooling already in
  the toolchain (Playwright is already used by review harnesses; keep it a
  devDependency usage only).
- Tokens only; both themes; dark default preserved.

## Testing strategy

- **Unit (`src/lib/pwa.js`):** registration gating (PROD only), update-event
  handling, online/offline transitions, cache-name versioning constant.
- **Component:** OfflineBadge shows/hides on events; Install button renders
  only when the prompt event is available; update toast action triggers
  reload.
- **Integration (Playwright, production build + `vite preview`):** SW
  registers; shell loads from cache on second visit; offline → cached shell +
  badge; `/api/*` never served from cache (assert via request interception);
  update toast appears on SW change; icons present in manifest responses.
- **Visual:** 1440/768/320 screenshots before/after — pixel-diff clean when
  offline/online with no install event; badge/install states screenshot both
  themes.
- **Axe:** 0 both themes with badge + update toast visible.
- Gates: `npm test && npm run lint && npm run build`.

## Boundaries

- **Always:** network-first data; user-initiated updates; versioned caches
  with purge; PROD-only SW; manifest icons from the approved stages mark.
- **Ask first:** new dependencies (e.g. vite-plugin-pwa); caching PocketBase
  file URLs; custom offline pages.
- **Never:** cache or replay failed writes (no offline queue — explicitly out
  of scope in the map); cache `/api/*`; commit `pb_data/` or secrets.

## Success criteria

1. Manifest is valid and served; install works on Android Chrome/desktop
   Chrome/Edge (install prompt or affordance) and Add-to-Home-Screen works on
   iOS Safari with correct icon/name/standalone display.
2. Second load serves the app shell from cache (instant paint); offline
   reload opens the cached shell with the offline badge.
3. `/api/*` requests are never served from cache; data always network-first;
   realtime untouched.
4. Update toast appears on new deployments and applies on user reload; no
   mid-session auto-reload.
5. SW is inactive in dev; active in production builds only.
6. Install button appears only where the browser supports it; dismissible.
7. No desktop pixel regression (1440/768) when no install/update/offline
   state is present; new states are AA and axe 0 both themes.
8. Gates green; dark default preserved.

## Out of scope (Deferred)

- Offline write queue / background sync (map: out of scope).
- Push notifications.
- Custom offline fallback pages beyond the cached shell.
- Workbox / vite-plugin-pwa (adds a dependency — ask first).

## Open questions (resolved 2026-12-05, Human approved recommended defaults)

1. **SW strategy:** **hand-rolled zero-dep worker** (no `vite-plugin-pwa`).
2. **Update UX:** **toast with explicit Reload action**, user-initiated.
3. **Install affordance:** **header Install button only when
   `beforeinstallprompt` fires**.
4. **Offline scope:** **read-only cached shell + badge**; API errors behave
   exactly as today (optimistic rollback); no write queue.
