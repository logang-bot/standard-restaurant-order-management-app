# Design

## Context

The repository holds only planning material (docs/design.md, a prototype, OpenSpec config). See proposal.md for why this skeleton comes first and how it departs from docs/design.md. The architecture is fixed by docs/design.md §7: Tauri 2, a Rust backend with an embedded axum HTTP + WebSocket server that alone owns the SQLite database, and a React + TypeScript + Tailwind CSS + shadcn/ui frontend. The app must run on Linux (WebKitGTK webview) and Windows (WebView2 webview). Development happens on Linux; npm is the package manager.

Requirements are in `specs/app-shell`, `specs/local-api`, `specs/live-events`, `specs/local-database` and `specs/localization`.

## Goals / Non-Goals

**Goals:**
- A layout where business rules live in a Rust crate that is testable with plain `cargo test`, without a webview or display.
- One API used the same way by the app window now and by a browser on the kitchen device later.
- Conventions later changes copy without rethinking: error codes, event envelope, migrations, strings, money, dates, tests.
- The same behavior on Linux and Windows, checked automatically on both.

**Non-Goals:**
- Installers, auto-update, code signing.
- Visual design beyond shadcn/ui defaults.
- Any API endpoint other than health, or any event other than `hello` and `resync`.

## Decisions

### 1. Repository layout: a Tauri-free `backend` crate

```
Cargo.toml              workspace: backend, src-tauri
backend/                axum server, database, events, errors (no Tauri dependency)
  src/bin/dev-server.rs headless backend for browser-only frontend work
  migrations/0001_baseline.sql
src-tauri/              Tauri host: resolves paths, starts backend, opens the window
src/                    React app (Vite)
  strings/es.ts         the single strings file
  lib/                  backend config, API client, event client, money, dates
scripts/                cross-platform Node scripts used by npm scripts
.github/workflows/ci.yml
```

- **Why:** the backend can be unit- and integration-tested in CI without WebKitGTK or WebView2, runs headless for frontend work in a normal browser, and is the same code the kitchen display will reach. The Tauri crate stays a thin host.
- **Alternative:** everything inside `src-tauri` (the Tauri template default). Rejected: tests would need the webview toolchain and the backend would be tied to the window.

### 2. Startup order: backend first, then the window

The Tauri `setup` hook resolves the app-data folder, calls `backend::start(config)` (open database → migrate → bind listener → spawn server on Tauri's async runtime) and only then creates the main window programmatically with an initialization script that sets `window.__BACKEND__ = { baseUrl, token }`. If `start` fails, the window is still created, with `window.__BACKEND__ = { startupError: "<code>" }`, and the UI renders the Spanish startup-error screen (codes: `database_too_new`, `migration_failed`, `database_open_failed`, `server_failed`).

- **Why:** the UI never races the backend (spec: "Backend ready before the UI") and startup failures are visible instead of a blank window.
- **Alternative:** declare the window in `tauri.conf.json` and have the UI poll `/api/health` until up. Rejected: needless retries, and the UI would need the port before the backend chose it.

### 3. Port: OS-assigned, loopback only

The server binds `127.0.0.1:0`; the OS picks a free port, passed to the window in `__BACKEND__`. Binding only to loopback satisfies "Loopback-only listening" and avoids the Windows Firewall prompt.

- **Alternative:** a fixed port. Rejected for now: a collision would stop the app from starting. A fixed, configurable port comes with `kitchen-display`, which needs a stable URL anyway.

### 4. Access token and origins

- 32 random bytes from the OS generator, base64url-encoded, created at each `backend::start`. Never logged.
- HTTP: `Authorization: Bearer <token>`. WebSocket: `?token=<token>` query parameter, because browsers cannot set headers on WebSocket requests. The server never logs query strings.
- Comparison in constant time.
- An axum middleware checks, in order: `Origin` (if present) is in the allowed list, else 403 `forbidden_origin`; token is valid, else 401 `unauthorized`. Requests with no `Origin` header (non-browser tools) still need the token.
- Allowed origins: `tauri://localhost` (Linux) and `http://tauri.localhost` (Windows; `useHttpsScheme` pinned to `false` in `tauri.conf.json` so the origin does not change silently). In debug builds only, also the Vite dev origin `http://localhost:1420`. CORS preflight responses allow exactly these origins and the `Authorization` and `Content-Type` headers.
- **Alternative:** Tauri IPC instead of HTTP for the window. Rejected in docs/design.md §7 (two APIs).

### 5. Errors

One `ApiError` enum in the backend implements axum's `IntoResponse` and produces `{"error": {"code", "message"}}`. Codes for this change: `unauthorized` (401), `forbidden_origin` (403), `not_found` (404, also the router fallback), `bad_request` (400, including axum JSON rejections), `internal` (500, generic message; details go to the log). Later changes add codes; existing codes never change meaning. The frontend's `strings/es.ts` has an `errors` map from code to Spanish text with a generic fallback.

### 6. SQLite access: `rusqlite` with a small own migration runner

- `rusqlite` with the `bundled` feature, so both platforms use the same SQLite version with no system library.
- Pragmas on open: `journal_mode=WAL`, `synchronous=FULL`, `foreign_keys=ON`, `busy_timeout=5000`.
- One connection behind a mutex, used from async handlers through `spawn_blocking`. With one user and low volume, a single writer is simple and avoids `SQLITE_BUSY`.
- Migrations: SQL files `backend/migrations/NNNN_name.sql` embedded with `include_str!` in an ordered list. Runner: read `PRAGMA user_version`; if it is higher than the latest known migration, fail with `database_too_new` before any write; otherwise for each pending migration `BEGIN IMMEDIATE` → run it → `PRAGMA user_version = N` → `COMMIT`, rolling back on error. Migrations must contain only statements that are valid inside a transaction. `0001_baseline.sql` creates no domain tables (it only establishes schema version 1).
- **Why not `sqlx`:** `persistence-and-backups` needs SQLite's online backup API, which `rusqlite` exposes and `sqlx` does not.
- **Why not `rusqlite_migration`:** it applies all pending migrations in one transaction, while the spec requires each migration in its own transaction, so a failure leaves the database at the last migration that succeeded. The runner is about 40 lines and fully tested.

### 7. Database path

In release builds the Tauri host resolves `app_data_dir()` (Windows: `%APPDATA%\<identifier>`, Linux: `$XDG_DATA_HOME/<identifier>` or `~/.local/share/<identifier>`) and passes it to the backend as a `PathBuf`; the file is `<app-data>/pedidos.db`. Paths are handled only as `Path`/`PathBuf`, never as strings with hard-coded separators.

Development builds (`cfg!(debug_assertions)`) use `.dev-data/` in the project root instead, resolved at compile time from the backend crate's location (`backend::dev_data_dir()`); the headless dev server uses the same folder by default (`--data-dir` overrides it). The folder is ignored by git.

- **Why:** otherwise a development run and an installed release on the same machine share one database. Running a development build with a new, unreleased migration would upgrade that database, and the installed app would then refuse it as "newer". It also keeps test data out of real data and makes resetting dev data a matter of deleting a folder.
- **Trade-off:** development runs don't exercise the app-data path. The release-build integration check (task 9.1) and a unit test of the folder choice cover it. The webview's own cache still goes to the app-data folder; only our database and logs move.

The Tauri `identifier` decides this folder, so it must be final before the first install at the restaurant; changing it later would make the app open a new, empty database. Proposed: `bo.restaurante.pedidos`.

### 8. Event channel

- `EventBus` wraps a `tokio::sync::broadcast` channel (capacity 256). `publish(type, data)` takes a mutex, increments `seq`, sends, releases, so `seq` order equals delivery order.
- Envelope: `{"seq": u64, "type": string, "data": object}`.
- `hello` and `resync` are per-client control events, not published on the bus; their `seq` is the last published `seq` at that moment, so a client always knows where it stands.
- On `RecvError::Lagged` the connection task sends `resync` and continues from the next available event.
- The server sends a WebSocket ping every 20 s so dead connections are noticed on both sides.
- In this change, nothing publishes domain events; tests publish on the bus directly.

### 9. Frontend structure

- Vite + React + TypeScript (strict), Tailwind CSS v4, shadcn/ui initialised with defaults.
- `lib/backend.ts`: reads `window.__BACKEND__`, falling back to `VITE_BACKEND_URL` / `VITE_BACKEND_TOKEN` when the UI runs in a normal browser against the dev server.
- `lib/api.ts`: `apiGet` / `apiSend` add the token, parse error bodies into an `ApiError` carrying `code`.
- `lib/events.ts`: `EventClient` with listeners for events, connection status and "reload needed" (on `resync` and after every reconnect). Reconnect delays 0.5 s, 1 s, 2 s, 4 s, 8 s, then 10 s, with ±20 % jitter, reset after a successful open. The timer and socket are injectable for tests.
- `ConnectionProvider` (React context) owns one `EventClient`; `Header` shows the app name and the indicator; `StartupError` renders when `startupError` is set.
- **Reduced motion:** a global CSS rule under `@media (prefers-reduced-motion: reduce)` sets animation and transition durations to near zero, and components use Tailwind `motion-safe:` variants for any animation.

### 10. Strings, money and dates without `Intl`

- `strings/es.ts` exports one `as const` object (app name, connection states, startup errors, error codes, month abbreviations, relative-time phrases). ESLint's `react/jsx-no-literals` (with `noStrings: true`) fails the lint step when text is written directly in JSX. `index.html` declares `lang="es-BO"`.
- `lib/money.ts`: `formatMoney(centavos)` throws unless `Number.isSafeInteger(centavos)`, then builds the string with integer division: sign, `Bs`, U+00A0, groups of three separated by `.`, `,`, two-digit centavos.
- `lib/dates.ts`: `formatShortDate`, `formatTime`, `formatRelative(date, now)` built from the month list in the strings file and the laptop's local time.
- **Why not `Intl`:** ICU data differs between WebKitGTK and WebView2 versions (for example `sept` versus `sep`, `BOB` versus `Bs`, spacing characters), and the spec requires identical output on both platforms.

### 11. Tests and commands

- Rust: `cargo test --workspace`. HTTP tests call the router with `tower::ServiceExt::oneshot`; WebSocket tests bind a real loopback port and connect with `tokio-tungstenite`; database tests use a temporary directory, including one with spaces and non-ASCII characters in its name.
- Frontend: Vitest + React Testing Library + jsdom; ESLint as part of the frontend check.
- `npm test` runs `scripts/test-all.mjs`, a Node script that runs `cargo test --workspace`, `eslint .` and `vitest run` and fails if any fails. A Node script instead of `&&` chains keeps it working the same under the Windows shell.
- `npm run tauri dev` runs the app; `npm run dev:backend` runs the headless dev server.

### 12. Logging

`tracing` with output to stdout and a daily rolling file in `<app-data>/logs` (14 files kept). The token and request query strings are never logged.

### 13. Cross-platform measures

- `.gitattributes`: text files normalised to LF, `*.ps1`/`*.bat` kept CRLF.
- No POSIX-only syntax in npm scripts; helper scripts are Node.
- CI (`.github/workflows/ci.yml`): matrix `ubuntu-latest` and `windows-latest`; installs WebKitGTK/libsoup dev packages on Ubuntu; runs `npm ci`, `npm test`, and `npx tauri build --no-bundle` as a compile check of the full app. Cargo and npm caches enabled.
- The CORS tests cover both the Linux and the Windows window origin, so either platform's origin is checked on every CI run.

## Risks / Trade-offs

- [The webview's cross-origin request from `tauri://localhost` or `http://tauri.localhost` to `http://127.0.0.1:<port>` may behave differently between WebKitGTK and WebView2] → CORS tests per origin in Rust, plus the manual integration check on a real Windows machine (task group 9).
- [WebKitGTK rendering issues on some Linux GPUs (blank window)] → document the `WEBKIT_DISABLE_DMABUF_RENDERER=1` workaround in the README; revisit if it happens on the restaurant's laptop.
- [`prefers-reduced-motion` is read from GTK settings on Linux and from "Show animations" on Windows] → manual check of both during the integration check.
- [A single database connection serialises all queries] → acceptable for one user; revisit only if a later change measures contention.
- [The OS-assigned port changes at every launch] → irrelevant until `kitchen-display`, which introduces a fixed, configurable port.
- [The token in the WebSocket URL could leak through logs] → the server never logs query strings, and the token dies at the next launch.
- [Changing the Tauri `identifier` after the first install would orphan the database] → decide it before installing at the restaurant (see Open Questions).

## Migration Plan

Greenfield: nothing to migrate. The first launch creates the app-data folder and a database at schema version 1. Rolling back means uninstalling; no user data exists yet.

## Open Questions

- Final app display name and Tauri `identifier` (proposed: "Pedidos" and `bo.restaurante.pedidos`). Both live in one place (`strings/es.ts` and `tauri.conf.json`) and can be changed until the first install at the restaurant without affecting specs or tasks.
