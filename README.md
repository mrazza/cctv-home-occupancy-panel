# 👁️ CCTV Home Occupancy Panel

A high-performance, real-time presence monitoring and occupancy reconciliation dashboard designed **exclusively** as a companion for the [mrazza/cctv-home-occupancy](https://github.com/mrazza/cctv-home-occupancy) daemon.

![CCTV Home Occupancy Panel Screenshot](screenshot.png)

---

## 🌟 Key Features

* **Real-Time Presence Monitoring (SSE + Fallback Polling)**: Connects via Server-Sent Events (`/api/stream/events`) for instant updates with automatic fallback to HTTP polling and tab-visibility throttling.
* **Above-the-Fold Command Layout**: Compact horizontal hero `StatusCard` with animated SVG occupancy ring, immediate `−` / `+` quick-adjust buttons (with **Undo** toast), pipeline mode chips, and state-reactive ambient lighting (emerald when Occupied, calm indigo when Vacant, muted rose/amber when Offline).
* **Flicker-Free Live Video Feed**: Double-buffered offscreen frame preloading, optional continuous **MJPEG Stream** mode, Pause/Resume, configurable refresh rate (`1s` / `2s` / `5s`), persisted `Zones` / `ROI` / `Enhance` preferences, inline zone legend, one-click snapshot download, and state-accurate HUD (`LIVE` / `IDLE` / `PAUSED` / `OFFLINE`, active track count, low-light indicator).
* **Activity Pulse Analytics**: Displays `24h` / `7d` occupancy segments, occupied percentage, and KPI totals from `/api/stats` (with automatic client-side fallback from loaded events).
* **Safe State Reconciliation**: Draft-preserving collapsible override form with `occupied >= 1` validation, optional audit reason, offline lock, and **Current → New** delta confirmation modal (`Esc` to close).
* **Session-Aware Activity Timeline & Near-Miss Triage**: Calendar day dividers, current-session badge, server-backed type/low-light filtering with pill counts, occupancy transitions (`1 → 2`), near-miss thumbnails or mini SVG trajectory sparklines, rejection reasons, quick ground-truth labeling, and dismissal.
* **Pro Inspection Lightbox v2**: Gallery navigation (`←` / `→`), `Esc` to close, `Space` to play/pause, slow-motion speeds (`0.25x` / `0.5x` / `1x`), `±0.1s` frame stepping, trajectory + daemon zone geometry SVG overlays, structured telemetry chips, and media download.
* **Presence Alerts & Diagnostics**: Muted-by-default header toggle for subtle Web Audio chimes and desktop notifications on new events, fullscreen kiosk mode, and an interactive connection diagnostics popover with latency, transport mode, uptime, media storage, and **Retry Now**.
* **Hardened Nitro API Proxy**: Strict route allowlisting, path-traversal blocking, sanitized `502` responses, and optional server-side `NUXT_API_TOKEN` Bearer forwarding.

---

## 🏗️ Technical Architecture

```mermaid
graph TD
    C[IP Cameras / CCTV Streams] -->|Video Feed| D["cctv-home-occupancy Daemon (:8000)"]
    D -->|SSE / REST / Media / Analytics| N[Hardened Nuxt 4 Proxy /api]
    N -->|Reactive State| U[Vue 3 Glassmorphic Dashboard UI]
    U -->|Adjust / Reconcile / Triage| N
```

### Stack Components
* **Framework**: [Nuxt 4](https://nuxt.com/) (Vue 3 Composition API, `<script setup>`, TypeScript)
* **Styling**: Pure CSS custom properties, specular glassmorphism, state-reactive ambient themes, `prefers-reduced-motion` support
* **Server Proxy**: Nitro H3 engine with allowlisted route forwarding and optional Bearer auth
* **Testing**: [Vitest](https://vitest.dev/) + Vue Test Utils + Happy DOM with **100% coverage** enforced

---

## ⚙️ Environment Configuration

Copy `.env.example` to `.env` or pass runtime `NUXT_*` environment variables:

```ini
# Remote CCTV home occupancy API base URL (proxy target)
NUXT_API_BASE_URL=http://localhost:8000

# Optional Bearer token forwarded server-side to the daemon (never exposed to the browser)
# NUXT_API_TOKEN=

# Dashboard header title override
NUXT_PUBLIC_PANEL_TITLE="CCTV OCCUPANCY PANEL"

# Fallback polling & feed intervals (ms)
# NUXT_PUBLIC_CCTV_REFRESH_INTERVAL=2000
# NUXT_PUBLIC_STATUS_POLL_INTERVAL=3000
# NUXT_PUBLIC_EVENTS_POLL_INTERVAL=5000
```

---

## 🚀 Getting Started

```bash
npm install
npm run dev      # Development server at http://localhost:3000
npm run build    # Production build
npm run preview  # Preview production build
```

---

## ⌨️ Keyboard Shortcuts

| Context | Key | Action |
| :--- | :--- | :--- |
| Live Feed Card | `Enter` / `Space` | Expand live video feed |
| Expanded Feed / Reset Modal | `Esc` | Close overlay |
| Snapshot Lightbox | `Esc` | Close lightbox |
| Snapshot Lightbox | `←` / `→` | Navigate previous / next event |
| Snapshot Lightbox (Video) | `Space` | Play / pause video |

---

## 🧪 Testing

```bash
npm run test            # Run all Vitest unit tests
npm run test:coverage   # Run with 100% branch/function/line/statement gate
```

---

## 🔗 Proxied API Contracts

All browser requests go through `/api/*` and are forwarded to `NUXT_API_BASE_URL`:

| Endpoint | Purpose |
| :--- | :--- |
| `GET /api/status` | Current occupancy, system state, telemetry, mode & uptime |
| `GET /api/events?limit=N&event_type=...&low_light_only=bool` | Activity log with `X-Total-Count`, transitions, clips & trajectories |
| `POST /api/adjust` | Atomic `±1` occupancy adjustment (`{ delta, reason? }`) with `/api/reset` fallback |
| `POST /api/reset` | Manual state override (`{ is_someone_home, current_occupancy, reason? }`) |
| `GET /api/frame?draw_tripwire=bool&draw_roi=bool&enhance_low_light=bool` | Live preview frame |
| `GET /api/stream/events` | Server-Sent Events (`status`, `activity`, `near_miss`) |
| `GET /api/stream/mjpeg?...` | Optional continuous MJPEG stream |
| `GET /api/stats?window=24h\|7d` | Occupancy summary, KPI counts & timeline segments |
| `GET /api/config` | Read-only geometry, thresholds, version & storage health |
| `GET /api/snapshot/{file}` & `GET /api/clip/{file}` | Event snapshots & replay clips |
| `GET /api/near_misses?limit=20&offset=0` | Near-miss diagnostics with `X-Total-Count` |
| `GET /api/near_miss/{clip}` & `GET /api/near_miss/thumb/{file}` | Near-miss replay clips & thumbnails |
| `POST /api/near_misses/{meta}/label` | Save ground-truth label (`true_enter`, `true_leave`, `porch_visit`, `false_positive`) |
| `DELETE /api/near_misses/{meta}` | Dismiss near-miss clip and metadata |
| `GET /api/health` | Daemon liveness/readiness endpoint |
