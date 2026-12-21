# Tasks

## 1. Scaffolding

- [x] 1.1 Add `.gitattributes` (text normalised to LF, `*.ps1`/`*.bat` CRLF) and a `.gitignore` for `target/`, `node_modules/`, `dist/` and local env files; verify `git check-attr text eol -- README.md` reports the expected values
- [x] 1.2 Create the Cargo workspace with an empty `backend` library crate and the `src-tauri` crate (Tauri 2, `identifier` `bo.restaurante.pedidos`, `useHttpsScheme: false`, no window declared in config); verify `cargo build --workspace` succeeds
- [x] 1.3 Create the Vite + React + TypeScript (strict) app in `src/` with `index.html` declaring `lang="es-BO"`, add `@tauri-apps/cli` as a devDependency and the `tauri`, `dev`, `build` npm scripts; verify `npm run build` succeeds
- [x] 1.4 Add Tailwind CSS v4 and initialise shadcn/ui with default theme; verify a shadcn `Button` renders in the dev build
- [x] 1.5 Add Vitest + React Testing Library + jsdom, ESLint with `eslint-plugin-react` (`react/jsx-no-literals`, `noStrings: true`), and `scripts/test-all.mjs` wired to `npm test` running `cargo test --workspace`, `eslint .` and `vitest run`; verify `npm test` passes on the empty project and fails when any one of the three fails

## 2. Local database (`local-database`)

- [x] 2.1 Implement opening the database file at `<data-dir>/pedidos.db`, creating the folder if missing, with pragmas WAL, `synchronous=FULL`, `foreign_keys=ON`, `busy_timeout`; verify with Rust tests for first launch, reopening an existing file, and a data dir whose path contains spaces and non-ASCII characters (`José Pérez`)
- [x] 2.2 Implement the migration runner (embedded ordered SQL list, `user_version`, one transaction per migration) and `0001_baseline.sql`; verify with Rust tests: new database reaches the latest version, up-to-date database runs nothing, older database applies only pending migrations in order and keeps existing rows
- [x] 2.3 Make a failing migration roll back and stop startup with `migration_failed`; verify with a Rust test using a test-only migration list where migration 2 succeeds and 3 fails, asserting the database ends at version 2 with none of migration 3's changes
- [x] 2.4 Refuse a database whose `user_version` is above the latest known migration with `database_too_new`, without writing; verify with a Rust test that the file's bytes are unchanged after the failed open
- [x] 2.5 Wrap the connection for async use (mutex + `spawn_blocking`) and expose the current schema version; verify with a Rust test that concurrent async callers all succeed
- [x] 2.6 Add a crash-safety test: commit some rows, start a transaction in a child process and kill it before commit, reopen; verify the database opens without error and contains none of the uncommitted rows

## 3. HTTP API (`local-api`)

- [x] 3.1 Implement `backend::start(config)` (open + migrate database, generate the token, bind `127.0.0.1:0`, spawn the axum server) returning the base URL and token, or a startup error code; verify with a Rust test that the returned address is a loopback address and that connecting to the laptop's non-loopback address on that port is refused
- [x] 3.2 Implement `ApiError` with the uniform body and codes `unauthorized`, `forbidden_origin`, `not_found`, `bad_request`, `internal`, plus a router fallback and JSON-rejection mapping; verify with Rust tests for an unknown route (404 `not_found`), a malformed JSON body (400 `bad_request`), and a forced handler failure (500 `internal` with no SQL, path or backtrace in the body)
- [x] 3.3 Implement the token middleware (Bearer header, constant-time compare); verify with Rust tests for valid token, missing token, and a token from a previous `start` (both 401 `unauthorized`)
- [x] 3.4 Implement the origin check and CORS (Linux and Windows window origins always; Vite dev origin only in debug builds); verify with Rust tests that `tauri://localhost` and `http://tauri.localhost` are accepted, an arbitrary web origin gets 403 `forbidden_origin`, a request without `Origin` but with the token is accepted, and the dev-origin decision function rejects the dev origin when built for release
- [x] 3.5 Implement `GET /api/health` returning `status`, app version and schema version; verify with a Rust test asserting the body and that the schema version matches the database
- [x] 3.6 Add `tracing` logging to stdout and a daily rolling file in `<data-dir>/logs` (14 kept), never logging the token or query strings; verify with a Rust test that a request carrying the token leaves no token text in the captured log output
- [x] 3.7 Add the `dev-server` binary (`--data-dir`, optional fixed `--port` and `--token` for browser work) and the `npm run dev:backend` script; verify `curl` against `/api/health` with the token returns 200

## 4. Live events (`live-events`)

- [x] 4.1 Implement `EventBus` (broadcast channel, mutex-guarded `seq` increment + send) and the envelope type; verify with Rust tests that consecutive publishes get consecutive `seq` values and are received in publish order
- [x] 4.2 Implement the `/api/events` WebSocket endpoint with token-in-query and origin checks, sending `hello` (app and schema version, current `seq`) first; verify with Rust tests over a real socket: valid connection receives `hello` first, missing/stale token and disallowed origin are refused
- [x] 4.3 Deliver published events to every connected client and nothing from before connection; verify with a Rust test using two clients and a late third client
- [x] 4.4 Send `resync` on broadcast lag and continue with later events; verify with a Rust test that publishes past the channel capacity while a client is not reading, then asserts it receives `resync` followed only by events after the gap
- [x] 4.5 Send a WebSocket ping every 20 s; verify with a Rust test using a shortened interval that the client receives pings

## 5. Tauri host (`app-shell`)

- [x] 5.1 In the `setup` hook, resolve `app_data_dir()`, call `backend::start`, then create the main window with an initialization script setting `window.__BACKEND__` (`baseUrl` + `token`, or `startupError`); verify with `npm run tauri dev` that the window opens and `/api/health` succeeds on the first request
- [x] 5.2 Add the single-instance plugin so a second launch restores and focuses the existing window; verify manually by launching the built app twice (including while minimized) and checking only one process remains
- [x] 5.3 Wire host logging to the backend's log setup in the app-data folder; verify a log file appears under `<app-data>/logs` after a launch
- [x] 5.4 Make development builds (and the headless dev server by default) keep the database and logs in `.dev-data/` in the project, release builds in the app-data folder; verify with a unit test of the folder choice and by running `npm run tauri dev`: the database appears in `.dev-data/` and the app-data folder's database is unchanged

## 6. Frontend shell, strings and formatting (`app-shell`, `localization`, `live-events`)

- [x] 6.1 Create `src/strings/es.ts` (app name, connection states, startup errors, error-code map with generic fallback, month abbreviations, relative-time phrases); verify with a Vitest test that every backend error code from task 3.2 and every startup error code has a Spanish entry
- [x] 6.2 Implement `lib/money.ts` `formatMoney`; verify with Vitest tests for 123450 → `Bs 1.234,50`, 0, 5, 123456789, -500, the non-breaking space, and rejection of 12.5 and unsafe integers
- [x] 6.3 Implement `lib/dates.ts` (`formatShortDate`, `formatTime`, `formatRelative(date, now)`); verify with Vitest tests for every scenario in the localization spec, including another year, 00:30, and a moment slightly in the future
- [x] 6.4 Implement `lib/backend.ts` and `lib/api.ts` (token header, `ApiError` with `code`, Spanish message lookup); verify with Vitest tests using a mocked `fetch` for success, a known error code, and an unknown error code falling back to the generic text
- [x] 6.5 Implement `lib/events.ts` `EventClient` (status listener, reload-needed on `resync` and after reconnect, backoff 0.5–10 s with jitter, reset on open); verify with Vitest tests using a fake WebSocket and fake timers: reconnects after a drop, delays grow and cap at 10 s, reload-needed fires on `resync` and on reconnect
- [x] 6.6 Implement `ConnectionProvider`, `Header` with the connection indicator, and the `StartupError` screen; verify with React Testing Library tests: *Conectado* when open, *Sin conexión, reintentando…* after a drop and back to *Conectado* on reconnect, and the startup error screen (no shell) when `startupError` is set
- [ ] 6.7 Add the global reduced-motion CSS rule and use `motion-safe:` for the indicator transition; verify with a test that the rule is present in the built CSS and manually by toggling the OS setting
- [x] 6.8 Verify the strings lint: add a temporary component with a JSX text literal and confirm `npm test` fails naming the file, then remove it

## 7. Cross-platform CI

- [ ] 7.1 Add `.github/workflows/ci.yml` with an `ubuntu-latest` + `windows-latest` matrix: install WebKitGTK/libsoup dev packages on Ubuntu, cache cargo and npm, run `npm ci`, `npm test` and `npx tauri build --no-bundle`; verify the workflow passes on both runners for the branch

## 8. Developer documentation

- [x] 8.1 Write `README.md`: prerequisites per OS (Linux: webkit2gtk-4.1, libsoup-3.0 and build tools; Windows: WebView2 runtime, MSVC build tools, Rust), `npm run tauri dev`, `npm run dev:backend` with browser use, `npm test`, where the database and logs live on each OS, and the `WEBKIT_DISABLE_DMABUF_RENDERER=1` workaround; verify by following it from a clean clone on Linux

## 9. Integration check

- [ ] 9.1 On Linux: run the built app; verify the header shows *Conectado*, `pedidos.db` exists under `~/.local/share/bo.restaurante.pedidos`, a second launch focuses the first window, and reduce-motion disables the indicator transition
- [ ] 9.2 On Windows: run the app built by CI or locally; verify the same four checks, with the database under `%APPDATA%\bo.restaurante.pedidos`, and that no firewall prompt appears
- [x] 9.3 Startup error path on either OS: set the database's `user_version` above the latest migration and launch; verify the Spanish "newer version" screen appears and the file is unchanged
- [x] 9.4 Reconnection end to end: run the UI in a browser against `npm run dev:backend` with a fixed port and token, stop the dev server, then start it again with the same port and token; verify the header goes to *Sin conexión, reintentando…* and back to *Conectado* without a page reload
- [ ] 9.5 Run `npm test` on Linux and confirm CI is green on both runners
