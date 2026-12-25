# Design

## Context

See proposal.md for the motivation. Current state that shapes the approach:

- **Theme.** `src/index.css` holds shadcn's default neutral colours in `:root`, an unused `.dark` block, and a `@theme inline` block that maps them to Tailwind. Nothing ever sets the `dark` class.
- **Radius.** `--radius-sm/md/lg` are computed as 0.6, 0.8 and 1 times one `--radius`. No single value gives the brief's 4 / 8 / 12.
- **Hard-coded colours.** `Header.tsx` (`emerald-500`, `amber-500`), `BackupWarning.tsx` and `RestoreNotice.tsx` (`amber-*`) use Tailwind colours directly.
- **Text size.** `Button`, `Label` and `Input` use `text-sm` (14px); the brief asks for 16px on buttons and fields.
- **Focus.** shadcn draws the ring at 50% opacity, and at 20% on destructive buttons. That is under 3:1.
- **Source of the values.** `docs/demo/css/themes/crisp.css`, with the mapping table in `DESIGN.md`.
- **Content security policy.** `tauri.conf.json` has no `font-src`, so fonts fall under `default-src 'self'`: files are allowed, `data:` URLs are not.
- **Tests.** Vitest runs in jsdom, which computes no layout or real styles. `src/reducedMotion.test.ts` already reads `index.css` from disk.

## Goals / Non-Goals

**Goals:**
- One place for every colour. Components use names (`bg-warning-soft`), never raw values.
- Later changes can add their own colours next to these without touching the ones here.
- Light and dark differ only in the values behind the names, so a screen built once works in both.

**Non-Goals:**
- Pixel parity with the demo. It is the reference for the look, not a layout to copy.

## Decisions

### 1. Nítido's values go straight into the shadcn variables
`:root` in `src/index.css` gets the values from `crisp.css` through the table in `DESIGN.md`. The `.dark` block gets the dark variant's values (decision 9). The chart and sidebar variables, which nothing uses, are deleted. Each block sets its own `color-scheme`, so fields and scrollbars follow the app's theme and not the system's.

The `@custom-variant dark` line stays, so any `dark:` class follows the app's switch instead of the operating system. The project's own components don't use `dark:`: the variables already change.

- *Alternative:* keep the demo's names and point the shadcn ones at them. That gives two names for each colour.

### 2. Extra colours: only those with a user now, plus statuses
Next to the shadcn variables, and mapped in `@theme inline`:

| Variables | Used by |
|---|---|
| `--primary-hover`, `--destructive-hover`, `--secondary-hover` | buttons |
| `--destructive-foreground` | text on destructive buttons |
| `--overlay` | the backdrop behind dialogs |
| `--destructive-text` | error messages (`#b02a25`, 6.0:1 on the background) |
| `--warning`, `--warning-soft`, `--warning-text` | backup warning, restored-data notice, connection dot |
| `--success`, `--success-text` | connection dot, *Cambios guardados* and similar |
| `--status-{new,preparing,ready,delivered,cancelled}-{bg,text,dot}` | `order-queue`, `talonarios` |
| `--shadow-sm`, `--shadow-md`, `--shadow-lg` | cards and dialogs |

The status colours have no user yet. They're included because they are part of the shared vocabulary and two later changes need them. Tile, bar and toast colours wait for the components that use them.

### 3. Radius set explicitly
`--radius-sm: 4px`, `--radius-md: 8px`, `--radius-lg: 12px`. The computed scale and the larger steps are removed.
- *Alternative:* adjust `--radius`. No value produces all three.

### 4. Inter from `@fontsource-variable/inter`
Imported in `src/main.tsx`, and set as `--font-sans` in `@theme`, with `system-ui, sans-serif` as fallback. Prices and dates that line up in columns use `tabular-nums`.

Vite turns very small assets into `data:` URLs, which the content security policy blocks. The build is therefore checked for fonts inlined that way. If there are any, `build.assetsInlineLimit` leaves fonts out; the policy isn't loosened.

- *Alternative:* copy the font file from the demo. The package is versioned and carries its licence.

### 5. Scaling with the root font size
`html { font-size: clamp(16px, calc(11.1px + 0.36vw), 18px) }`, from the brief. Tailwind's text, spacing and control sizes are in `rem`, so everything scales together. Fixed `px` sizes are avoided in components, except borders, radius and the ring.

### 6. shadcn components are edited in place
- `Button`: `text-base font-semibold`; heights 2.5rem by default and 3rem for `lg`; hover uses the hover colours. Sizes nothing uses are removed.
- `Input`, `Label`: `text-base`. `DialogDescription`: `text-base`, so the two dialogs stop overriding it.
- Focus: a solid 3px CSS outline, 2px off the control, in `--ring`, for every variant including destructive and the dialog's close button. Tailwind's `ring-offset` isn't used, because it paints the gap in one fixed colour and would show on the amber notice.
- shadcn's `dark:` classes are removed from these files; they would override the variables.
- `Dialog`: `--shadow-lg`, 12px radius, and the brief's backdrop colour.

These files belong to the project, which is how shadcn is meant to be used.
- *Alternative:* pass classes at each use. Every new screen would have to remember them.

### 7. Desktop behaviour in one module
`src/lib/desktopBehavior.ts` exports `installDesktopBehavior({ allowReload })`, called from `main.tsx` before rendering, with `allowReload: import.meta.env.DEV`. It returns a function that removes the listeners, for tests. It follows `docs/demo/js/app.js`:
- `contextmenu`: prevented unless the target is inside `input` or `textarea`.
- `keydown`, in the capture phase: prevents Ctrl with F, G, P, S, U, O, J, H, +, -, = and 0, plus F3 and F7. `_` and `*` are included, because they are the Shift versions of the zoom keys on some keyboards. Ctrl+Alt is left alone, because it is how AltGr characters arrive on Windows. Without `allowReload`, also F5 and Ctrl+R, with or without Shift.
- `wheel` with Ctrl, not passive: prevented.

It only calls `preventDefault`, and never stops the event, so the app can later give one of these keys its own meaning (for example Ctrl+F for the menu search).

Text selection is CSS: `user-select: none` on `body`, `text` on `input` and `textarea`, with the `-webkit-` prefix for WebKitGTK.

- *Alternative:* turn the shortcuts off in the Tauri host. WebView2 has a switch for that and WebKitGTK doesn't, so the two would differ.

### 8. How it's tested
- **Both themes:** the theme test runs every contrast check on light and dark, and fails if one defines a colour the other doesn't.
- **Theme values:** a Vitest test reads `src/index.css` from disk, as the reduced-motion test does. It computes the contrast of each text/background pair and of the ring, and fails below 4.5:1 or 3:1.
- **No raw colours:** a test scans `src/components/**/*.tsx` for Tailwind palette classes (`amber-500`) and hex values, so later screens keep to the theme.
- **Desktop behaviour:** unit tests dispatch events and check `defaultPrevented`.
- **What jsdom can't show** (font, sizes, focus, menus): checked in the running app on Linux with screenshots at 1366×768, 1920×1080 and 800×600. The Windows part joins the checks already listed in `docs/pending-checks.md`.

### 9. Dark variant: Nocturno's surfaces, Nítido's meaning
The values come from `docs/demo/style-options/night.css`, except:
- **Main colour:** a lighter teal (`#45b8ad`, dark text on it) instead of saffron, which would look like the amber warnings.
- **Statuses:** Nocturno has *Nuevo* amber and *Preparando* blue. They are swapped, so each status keeps its colour in both themes.
- **Translucent tints** are written as the solid colour they give on `--card`, so contrast can be tested.
- **Danger hover** is `#b32b31`; Nocturno's own gives only 4.33:1 with white text.
- Its font, radius, pills and glows aren't used.

*Alternative:* invert Nítido's greys. It gives a palette nobody has seen, when the demo already has a tested one.

### 10. Switching theme
`src/lib/theme.ts` reads and saves `light` or `dark` in `localStorage` (`pedidos.theme`) and sets the `dark` class on `<html>`. `main.tsx` applies it before the first render, so the startup error follows it too. Any other value, or storage that fails, means light. `ThemeToggle` in the header is an icon button whose label names what it will do: *Usar tema oscuro* or *Usar tema claro*.

It is a preference of the laptop's screen, not restaurant data. That is why it stays out of the database: it needs no API, works when the backend didn't start, and restoring a backup doesn't change it.

- *Alternative:* follow the operating system. The counter's look could then change without anyone in the app choosing it.

## Risks / Trade-offs

- [A shortcut is handled by the webview before the page sees it] → Checked by hand on both systems. If one gets through on Windows, WebView2's own switch can be added in the host.
- [Paths and error messages can't be selected to copy] → Accepted. Details for support are in the log file. If a value ever needs copying, that element can allow selection.
- [Bigger text makes the header wrap at 800px, with the backup warning showing] → Included in the 800×600 check; the header may wrap onto a second line but not hide a button.
- [Updating a shadcn component with its CLI would overwrite the edits] → The no-raw-colours and contrast tests catch part of it, and the diff shows the rest.
