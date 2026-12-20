# Proposal

## Why

Every planned change (persistence, menu, employees, orders, talonarios) needs the same running app underneath: a desktop window, a Rust backend that owns the database and exposes one HTTP + WebSocket API, a React UI that only talks to that API, and agreed conventions for Spanish text, money and tests. Building that skeleton first, with no features, means the cross-cutting decisions are made once and every later proposal only adds behavior.

This change implements docs/design.md:
- §7 Architecture: Tauri 2 app, embedded axum server on localhost, "the database belongs to the backend", live updates over WebSocket, React + TypeScript + Tailwind CSS + shadcn/ui, SQLite with versioned migrations, Spanish-only UI with a single strings file, BOB amounts in es-BO format.
- §8 UX principle 5: animations turn off when the system's "reduce motion" setting is on (established in the shell so later screens inherit it).
- §11 proposal 0, `app-foundation`.

## What Changes

- A Tauri 2 desktop app that opens one window and refuses a second instance (the second launch focuses the existing window).
- An embedded Rust HTTP + WebSocket server, started before the UI loads, listening on the loopback interface only and protected by a per-launch access token.
- A health endpoint and a uniform JSON error format with stable error codes that the UI maps to Spanish messages.
- A WebSocket event channel with a versioned envelope, broadcast to every connected client, with a `resync` signal when a client may have missed events. The UI reconnects automatically and shows the connection state.
- A SQLite database file in the operating system's app-data folder, in WAL mode, with a migration runner that applies versioned migrations at startup and an empty baseline migration. No domain tables yet.
- A React shell: Spanish header with the app name and a connection indicator (*Conectado* / *Sin conexión, reintentando…*), and an empty main area that later changes fill.
- One Spanish strings file for all UI text, plus shared formatting for money (integer centavos → `Bs 1.234,50`) and dates (`20 dic`, `hace 3 min`).
- Test setup: Rust tests with `cargo test`, frontend tests with Vitest + React Testing Library, and one command that runs both.
- Support for **Linux and Windows**, with continuous integration that builds and tests on both.

### Departures from docs/design.md

1. **Database location and migrations move here.** §11 lists "the migrations setup" under `app-foundation` but "database, migrations, app-data location" under `persistence-and-backups`. A migration runner needs a database file, so this change creates the file in the app-data folder (WAL mode) and runs migrations. `persistence-and-backups` keeps automatic backups, restore, the backup warnings and the uninstaller check.
2. **Per-launch access token.** Not in the design. Without it, any program on the laptop could call the localhost API. The token is generated at each launch and handed only to the app's own window.
3. **Money is formatted by the app's own integer code**, not by `Intl.NumberFormat('es-BO', { currency: 'BOB' })`. The output is always `Bs 1.234,50` regardless of the webview's locale data, which settles the "to be verified in the target webview" note in §7.
4. **Linux and Windows are both supported platforms** (decided 2026-12-20). This answers the operating-system half of §10.2 item 4; whether the laptop has a touchscreen is still open. Every behavior in this change must work the same on both.

### Out of scope

- Any domain data or feature: menu items, categories, employees, PINs, orders, statuses, settings, the business-day boundary, talonarios, ticket preview, PDF.
- Automatic backups, restore, backup warnings, and verifying that the uninstaller keeps app data (`persistence-and-backups`).
- Installers and the WebView2 bootstrapper packaging (a later change; this change only builds and runs the app).
- LAN access and a fixed port (`kitchen-display`).
- The visual style (palette, typography, logo): the shell uses shadcn/ui defaults until the visual style step.
- Accounting, payments, invoicing, reports, physical ticket printing.

## Capabilities

### New Capabilities

- `app-shell`: the desktop application itself: supported platforms, one window, single instance, backend-before-UI startup, the Spanish header with the connection indicator, and reduce-motion behavior.
- `local-api`: the backend HTTP API contract: loopback-only listening, access-token protection, allowed origins, the health endpoint, and the uniform error format.
- `live-events`: the WebSocket event channel: authentication, event envelope, broadcast to clients, the `resync` signal, and client reconnection.
- `local-database`: the database file's location and mode, versioned migrations applied at startup, refusal of newer databases, and the rule that only the backend opens it.
- `localization`: Spanish-only UI text from a single strings file, and es-BO formatting of money from integer centavos and of dates.

### Modified Capabilities

None (no existing specs).

## Impact

- **New code:** Cargo workspace with a `backend` crate (server, database, events, no Tauri dependency) and a `src-tauri` host crate; a Vite + React + TypeScript app in `src/`.
- **New dependencies:** Rust: tauri 2 and the single-instance plugin, axum, tokio, rusqlite (bundled SQLite), serde, tracing. Frontend: React, TypeScript, Vite, Tailwind CSS, shadcn/ui, Vitest, React Testing Library, ESLint, `@tauri-apps/cli`.
- **Developer machines:** Linux needs webkit2gtk-4.1 and libsoup-3.0; Windows needs the WebView2 runtime and the MSVC build tools.
- **Repository:** `.gitattributes` for line endings, a GitHub Actions workflow running on Linux and Windows, README developer instructions.
- **User data:** creates the app-data folder and an (empty-schema) database file on first launch.
