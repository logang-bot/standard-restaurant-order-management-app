# Pedidos: restaurant order system

Offline desktop app for registering walk-in orders at a restaurant counter. Runs on **Linux and Windows**.

- Product design: [`docs/design.md`](docs/design.md)
- Planned and in-progress changes: [`openspec/`](openspec/)
- Lost PIN or recovery code: [`docs/lost-pin.md`](docs/lost-pin.md)
- Checks still to do by hand: [`docs/pending-checks.md`](docs/pending-checks.md)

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

### Record the demo video

```sh
npm run demo:video
```

It plays the app by itself: a quick tour, then the reservations, slowly. It needs Microsoft Edge. The restaurant, its customers and its reservations are made up, and are created again each time in `.dev-data/demo-video/`; your own development data isn't touched.

1. Wait until the app's window opens and the terminal says *Ready*.
2. Start the screen recorder (on Windows, Win+Shift+R) and choose the app's window.
3. Click an empty part of the app's header, so the recorder no longer has the keyboard, and press **F9**. It starts after 3 seconds.
4. The last screen stays. Stop the recorder and close the window, which also stops the servers.

| Option (after `--`) | What it does |
|---|---|
| `--speed 1.2` | Everything 20% faster. Below 1 it is slower. |
| `--from reservations` | Only the reservations. |
| `--no-wait --shots <folder>` | For checking it: starts without F9 and saves a picture of each step. |

The scenes are in `scripts/demo/walkthrough.mjs`, their pace in `pace.mjs` and the data in `seed.mjs`. They use the texts on screen, so a change to `src/strings/es.ts` can need one there too.

### Tests

```sh
npm test
```

Runs, in order: Rust tests (`cargo test --workspace`), the TypeScript type check, ESLint, and the frontend tests (Vitest). It fails if any of them fails. CI runs the same command on Linux and Windows, then builds the installers and keeps them as artifacts of the run (`.github/workflows/ci.yml`).

## Production build

Build on the operating system you are building for (Linux installers on Linux, Windows installers on Windows):

```sh
npx tauri build
```

This compiles an optimised release and creates installers in `target/release/bundle/`:

| System | Output |
|---|---|
| Linux | `deb/*.deb` and `appimage/*.AppImage` |
| Windows | `nsis/*-setup.exe` |

- The Windows installer includes the WebView2 runtime, so installing needs no internet (building it does). It installs for the current user, without administrator rights.

For just the app, without installers (faster):

```sh
npx tauri build --no-bundle
```

The program is then `target/release/pedidos` (Linux) or `target\release\pedidos.exe` (Windows).

Release builds keep their data in the operating system's app-data folder (see below), never in the project. Build outputs live under `target/`, which git ignores.

The installers are not code-signed yet, so Windows shows a SmartScreen warning when one is opened.

Uninstalling with the default options keeps the restaurant's data. On Windows, leave "Delete the application data" unticked.

## Where data lives

| Build | Folder |
|---|---|
| Development (`npm run tauri dev`, `npm run dev:backend`) | `.dev-data/` in the project |
| Release on Linux | `~/.local/share/bo.restaurante.pedidos/` (or `$XDG_DATA_HOME/bo.restaurante.pedidos/`) |
| Release on Windows | `%APPDATA%\bo.restaurante.pedidos\` |

Each folder holds the database (`pedidos.db`), after a restore the database it replaced (`pedidos.before-restore.db`), and the logs (`logs/pedidos.YYYY-MM-DD.log`, last 14 days kept). The webview's own cache files always go to the app-data folder.

The folder name comes from the app identifier `bo.restaurante.pedidos` in `src-tauri/tauri.conf.json`. Changing it after the app has been installed at the restaurant would make the app open a new, empty database.

## Backups

Set up in the app under **Administrar → Copias de seguridad**. Until a folder is chosen, the header shows a warning.

- **Where they go.** To the folder the manager chooses, as `pedidos-2026-12-25_143005.db`. Keep that folder **off the laptop**: a cloud-synced folder, or a USB stick that isn't always plugged in. A backup on the same disk is lost with the laptop.
- **When.** When the app closes, once every 24 hours while it runs, and with *Hacer copia ahora*.
- **How long.** Everything from the last 48 hours, then the latest of each day for 30 days (adjustable). Other files in the folder are never touched.
- **On a new laptop.** While the app has no data, its backups never delete older ones, and restoring one doesn't either. The restored data brings its own days to keep, unless they were already changed on the new laptop. From then on, old backups follow those days again.

**Restoring** replaces all current data with the backup's, and restarts the app. The current data is saved first as an *Antes de restaurar* backup.

**Undoing a restore.** Restore the backup marked *Antes de restaurar* in the list.

**Moving to a new laptop:**

1. Connect the drive with the backups (or let the cloud folder finish syncing).
2. Install the app and open it.
3. Click *Restaurar una copia*, choose the folder with the backups and click *Buscar copias*.
4. Restore the copy it suggests, the newest one with data. The employees and their PINs come back with it, and new backups go to that folder.

**Development builds** name their backups `pedidos-dev-…` and ignore the installed app's, even in the same folder. To test with a real backup, copy it and rename the copy to `pedidos-dev-2026-12-20_220500.db`.

`npm run tauri dev` can't restart itself after a restore: the window comes back blank because the Vite server stops with the app. Start it again by hand, or use `npx tauri build --debug --no-bundle` and run `target/debug/pedidos`.

## Troubleshooting

**Blank or white window on Linux.** Some GPU drivers don't work with WebKitGTK's DMA-BUF renderer. Start the app with it disabled:

```sh
WEBKIT_DISABLE_DMABUF_RENDERER=1 npm run tauri dev
```

**"Los datos fueron creados por una versión más nueva de la aplicación".** The database was written by a newer version of the app (for example, after downgrading). The app does not touch the file; install the newer version.
