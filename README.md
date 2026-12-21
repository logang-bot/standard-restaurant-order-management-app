# Pedidos: restaurant order system

Offline desktop app for registering walk-in orders at a restaurant counter. Runs on **Linux and Windows**.

- Product design: [`docs/design.md`](docs/design.md)
- Planned and in-progress changes: [`openspec/`](openspec/)

## How it fits together

| Part | Where | What it does |
|---|---|---|
| Backend | `backend/` | Rust crate: SQLite database, HTTP + WebSocket API on `127.0.0.1`, all business rules. No Tauri dependency. |
| Desktop host | `src-tauri/` | Tauri 2 app: starts the backend, then opens the window and passes it the API address and a per-launch access token. |
| UI | `src/` | React + TypeScript + Tailwind CSS + shadcn/ui. Talks to the backend only over HTTP and WebSocket. |

All user-facing text is Spanish and lives in [`src/strings/es.ts`](src/strings/es.ts); the linter rejects text written directly in components.

## Prerequisites

Both systems need **Node.js 22+** (with npm) and **Rust** (stable, via [rustup](https://rustup.rs)).

**Linux** (Debian/Ubuntu package names; use your distribution's equivalents):

```sh
sudo apt install build-essential libwebkit2gtk-4.1-dev libsoup-3.0-dev \
  libayatana-appindicator3-dev librsvg2-dev libxdo-dev libssl-dev
```

On Arch-based systems: `webkit2gtk-4.1 libsoup3 base-devel`.

**Windows:**

- Microsoft C++ Build Tools ("Desktop development with C++" workload).
- WebView2 runtime (preinstalled on Windows 10/11; otherwise install the Evergreen runtime from Microsoft).
- Rust with the MSVC toolchain (the rustup default on Windows).

Then, in the project folder:

```sh
npm install
```

## Development

### Run the app

```sh
npm run tauri dev
```

Compiles the backend (the first run takes a few minutes), starts the Vite dev server, and opens the app window. UI changes reload instantly; Rust changes rebuild and restart the app. Stop it by closing the window or pressing Ctrl+C.

Development builds keep their database and logs in **`.dev-data/`** in the project folder (ignored by git), never in the folder the installed app uses. Delete `.dev-data/` to start over with an empty database.

### UI in a normal browser

Run the backend without the window, with a fixed port and token:

```sh
npm run dev:backend -- --port 4000 --token dev
```

In a second terminal start the UI, pointing it at that backend:

```sh
# Linux / macOS
VITE_BACKEND_URL=http://127.0.0.1:4000 VITE_BACKEND_TOKEN=dev npm run dev
```

```powershell
# Windows PowerShell
$env:VITE_BACKEND_URL="http://127.0.0.1:4000"; $env:VITE_BACKEND_TOKEN="dev"; npm run dev
```

Open <http://localhost:1420>. This backend also uses `.dev-data/` (pass `--data-dir` to choose another folder), so it sees the same data as `npm run tauri dev`. Run one or the other, not both at once.

### Tests

```sh
npm test
```

Runs, in order: Rust tests (`cargo test --workspace`), the TypeScript type check, ESLint, and the frontend tests (Vitest). It fails if any of them fails. CI runs the same command plus an app build on Linux and Windows (`.github/workflows/ci.yml`).

## Production build

Build on the operating system you are building for (Linux installers on Linux, Windows installers on Windows):

```sh
npx tauri build
```

This compiles an optimised release and creates installers in `target/release/bundle/`:

| System | Output |
|---|---|
| Linux | `deb/*.deb`, `rpm/*.rpm`, `appimage/*.AppImage` (plus `pacman/` on Arch-based systems) |
| Windows | `msi/*.msi` and `nsis/*-setup.exe` |

For just the app, without installers (faster, used by CI):

```sh
npx tauri build --no-bundle
```

The program is then `target/release/pedidos` (Linux) or `target\release\pedidos.exe` (Windows).

Release builds keep their data in the operating system's app-data folder (see below), never in the project. Build outputs live under `target/`, which git ignores.

> Installers are not yet ready to hand to the restaurant: confirming the uninstaller keeps the data, the WebView2 bootstrapper and code signing come in later changes.

## Where data lives

| Build | Folder |
|---|---|
| Development (`npm run tauri dev`, `npm run dev:backend`) | `.dev-data/` in the project |
| Release on Linux | `~/.local/share/bo.restaurante.pedidos/` (or `$XDG_DATA_HOME/bo.restaurante.pedidos/`) |
| Release on Windows | `%APPDATA%\bo.restaurante.pedidos\` |

Each folder holds the database (`pedidos.db`) and the logs (`logs/pedidos.YYYY-MM-DD.log`, last 14 days kept). The webview's own cache files always go to the app-data folder.

The folder name comes from the app identifier `bo.restaurante.pedidos` in `src-tauri/tauri.conf.json`. Changing it after the app has been installed at the restaurant would make the app open a new, empty database.

## Troubleshooting

**Blank or white window on Linux.** Some GPU drivers don't work with WebKitGTK's DMA-BUF renderer. Start the app with it disabled:

```sh
WEBKIT_DISABLE_DMABUF_RENDERER=1 npm run tauri dev
```

**"Los datos fueron creados por una versión más nueva de la aplicación".** The database was written by a newer version of the app (for example, after downgrading). The app does not touch the file; install the newer version.
