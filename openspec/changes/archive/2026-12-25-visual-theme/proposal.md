# Proposal

## Why

The app still has the default look of its component library: greys, the system font and small text. The restaurant has now chosen the **Nítido** theme. Bringing it in before `menu-catalog` means every new screen is built once, in its final look, instead of being restyled later.

The app also still behaves like a web page in places: right-click opens the browser's menu, and F5 reloads. Once orders exist, a reload would drop the order in progress.

This change implements docs/design.md:
- §8 UX principles and decisions: "Modern and polished", and the visual style decision (Nítido).
- §7 Architecture: "It feels like a real app".
- §11 proposal 2, `visual-theme`.

The tokens and their meaning are in the design brief, `DESIGN.md`.

## What Changes

- **Nítido colours** replace the default greys everywhere, including the colours for order statuses, warnings and success messages that later changes will use.
- **A dark variant**, *Nítido oscuro*, with a sun/moon button in the header to switch. Light is the default, and the choice is remembered on the laptop. Everything except the colours and shadows is the same in both.
- **Inter** is the app's font. It ships inside the app, so it looks the same on Linux and Windows and needs no internet.
- **Larger text and controls.** Body text and buttons are at least 16px, and everything scales up slightly on a larger window (16px at 1366 wide, 18px at 1920).
- **Corners, shadows and keyboard focus** follow the brief. The focus ring is solid, so it can be seen on every surface.
- **Existing screens are brought in line:** header, backup warning, restored-data notice, Administrar, Copias de seguridad and its dialogs, *Restaurando…*, and the startup error.
- **The connection is only mentioned when it is lost.** The permanent *Conectado* could be read as "there is internet", but it meant the app's own backend.
- **Desktop behaviour:** outside text fields there is no browser menu and no text selection. The browser's find, print, save, zoom and reload shortcuts do nothing.
- **`DESIGN.md` describes only Nítido**, light and dark. The demo keeps the other themes as a record.

### Departures from the design brief

- **Dark mode is added.** The brief had one chosen theme. The dark colours reuse the surfaces of the demo's rejected third option, Nocturno, with Nítido's teal and the same meaning for every status colour.
- **Reload still works in development builds.** The brief blocks it in the app; developers need it, and the restaurant never runs those builds.

### Out of scope

- The menu tiles, category pills, order bar, queue cards, toasts and PIN pad. Each arrives with the change that needs it, together with its own colours.
- The dialog zoom from the button that opened it, and the other demo animations.
- Following the operating system's dark setting, or a schedule for switching.
- A different theme for each employee.
- A logo or a new app icon.
- Any change to the backend, the API or the database.
- Accounting, payments, invoicing, reports, physical ticket printing.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-shell`: adds requirements for the app's look (offline font, readable text, contrast, visible keyboard focus), for switching between light and dark, and for behaving like a desktop app (no browser menu, text selection or browser shortcuts). The connection indicator is shown only when the connection is lost.
- `live-events`: the reconnection scenario no longer mentions *Conectado*.

## Impact

- **Frontend:** `src/index.css`, `src/main.tsx`, the components in `src/components/ui/`, and the existing screens' styles. New `src/lib/theme.ts` and `ThemeToggle.tsx`. The only new Spanish texts are the switch's labels; *Conectado* is removed.
- **New dependency:** `@fontsource-variable/inter` (OFL-1.1). It adds the font files to the installer.
- **Docs:** `DESIGN.md`, `README.md` if it mentions the look or shortcuts.
- **Other changes:** `persistence-and-backups` is still open and also adds to `app-shell`. The two add different requirements, so they can be archived in either order.
