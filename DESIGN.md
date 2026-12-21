# Design brief

The visual style of the order app. There are two candidate themes, **Nítido** and **Cálido**. The client picks one after seeing a recording of each; until then both are recorded here. The demo in `docs/demo/` implements both (`#style=crisp`, `#style=warm`). The third option tried, Nocturno, was rejected and stays in `docs/demo/style-options/` as a record.

## Personality

Custom: a **counter tool**. It should be modern and polished, not a legacy POS. It is used all day at a busy counter by people who aren't technical, so the text is large, the targets are big, the colours are calm, and nothing gets in the way. Both themes share the layout, sizes, spacing and icons. They differ only in tone:

| Ingredient | Nítido (`crisp`) | Cálido (`warm`) |
|---|---|---|
| Base personality | Plain/Neutral: precise business software | Startup/Upbeat: friendly, food-like |
| Typeface | Inter | Plus Jakarta Sans |
| Colour | White and cool greys, deep teal main colour `#0d6e66` | Cream `#f6efe4`, paprika main colour `#b8482a`, espresso order bar `#2b211a` |
| Menu tiles | Flat, 1px border, 4px category stripe on the left, 8px radius | Soft shadow, 6px category edge on top, 16px radius |
| Category pills | Rounded rectangles | Full pills; the selected pill is espresso |
| Order bar | Light panel, strong teal Register button | Dark espresso panel, paprika Register button |
| Focus ring | Teal | Espresso; peach `#f6bf98` on the espresso bar. Never paprika, so it can't be mistaken for a tile's "in the order" ring |
| Shadows | Almost none: a light one on hover, a medium one under the order bar, one on dialogs | Light, warm-tinted shadows on tiles and the bar, a paprika glow under Register |
| Radius | 4 / 8 / 12 | 8 / 12 / 16 |
| Icons | Lucide (both) | Lucide (both) |
| Images | None. Category colour does the work; no food photos | Same |

## Audience and goal

Receptionists at the counter, on a laptop at 1366×768 or 1920×1080, all in Spanish (es-BO). Main action: register an order in a few taps, then move it along the queue. A manager uses the same app, behind a PIN, to manage the menu, prices and categories.

```tokens
personality: custom — counter tool (two candidate themes: Nítido plain-neutral, Cálido startup-upbeat)
font-families: Inter, Plus Jakarta Sans, ui-monospace, Consolas
icon-pack: lucide
type-scale: 12 14 16 18 20 24 28
spacing-scale: 2 4 8 12 16 24 32 40 48
palette: crisp primary #0d6e66, grey #556371, ink #16202a, bg #f3f5f7, danger #c4302b; warm primary #b8482a, grey #6b5c50, ink #2b211a, bg #f6efe4, bar #2b211a, danger #a3172f
radius: 4 8 12 16 999
shadows: crisp sm 0 1px 2px rgba(16,32,42,.05); md 0 4px 12px rgba(16,32,42,.07); lg 0 16px 40px rgba(16,32,42,.18) — warm sm 0 1px 2px rgba(74,45,20,.06), 0 2px 6px rgba(74,45,20,.05); md 0 4px 14px rgba(74,45,20,.10); lg 0 16px 40px rgba(43,33,26,.22); bar 0 10px 28px rgba(43,33,26,.22); glow 0 6px 16px rgba(184,72,42,.25)
relax: UX-04
```

## Tokens in detail

Every size is in `rem` on a root font size that scales with the window: `clamp(16px, calc(11.1px + 0.36vw), 18px)`. That is 16px at 1366 wide (and below) and 18px at 1920, so body text is never under 16px and the small caps labels never under 12px. The px values above are at 16px.

- **Type scale** (rem): 0.75 / 0.875 / 1 / 1.125 / 1.25 / 1.5 / 1.75.
  - 0.75 is used only for small caps labels (category name on a tile, the status badge).
  - Body and buttons use 1. The screen title uses 1.25. Kitchen notes and error messages use 1, never smaller.
  - Tile names snap to 1.5, 1.25 or 1.125 by tile height, and the price sits one step below (1.125 or 1). Tiles are never shorter than 108px at 16px root (a two-line name, the price and the category label); with more items the grid scrolls instead of shrinking the text.
  - Weights: 400 for text, 600 for labels and buttons, 700 for names, prices and headings. 800 only for the Register total, order numbers and the ANULADO stamp on the ticket.
  - Numbers are tabular wherever they line up (prices, totals, order numbers).
- **Spacing scale** (rem): 0.125 / 0.25 / 0.5 / 0.75 / 1 / 1.5 / 2 / 2.5 / 3. The 2.5 step is the inset for text after a leading icon or the "Bs" prefix.
- **Control height:** 3.25rem in the order bar, so the input, the order chips and Register line up.
- **Status colours** (`bg / text / dot`). The two themes use their own tints, but the meaning is the same:

  | Status | Colour | Nítido | Cálido |
  |---|---|---|---|
  | Nuevo | blue (a dusty blue in Cálido, kept out of the paprika family) | `#e1eefc / #1b4d8c / #3b82d6` | `#dfeaf1 / #245170 / #4a83ad` |
  | Preparando | amber | `#fff0d3 / #774900 / #df9a12` | `#fcefca / #7a5000 / #dc9d00` |
  | Listo | green | `#dcf3e5 / #11623c / #1f9d57` | `#dbefdc / #22653a / #39985a` |
  | Entregado | grey | `#eef1f4 / #56626e / #98a3ae` | `#ede7df / #675b51 / #a5978a` |
  | Anulado | red | `#fde4e3 / #9f2428 / #d64b4b` | `#f7dfdc / #962b26 / #cc5048` |

- **Category colours** (the manager picks one per category): `#e07a1f` orange, `#d64545` red, `#c99a06` mustard, `#8c5a3c` brown, `#2f80c9` blue, `#9a5bd0` purple, `#1f9d77` green, `#d9468f` pink.
- **Danger:** `#c4302b` in Nítido, crimson `#a3172f` in Cálido, with white text (5.5:1 and 7.7:1). Cálido's danger is a different hue from paprika, so a destructive button never looks like the main one.
- **Focus:** a 3px ring, 2px off the control. Each theme sets `--focus`, `--bar-focus` (inside the order bar) and the toast uses its own text colour, so the ring shows on every surface (3:1 or more).
- **Placeholders** use the muted text colour (`--ink-2`, 5.6:1 or more), because the searches have no other label.
- **Ticket paper:** the system monospace font (Consolas on Windows) on an off-white receipt, 80 mm wide. It's a preview of the printed talonario, not an app surface.
- **Contrast:** every text/background pair is at least 4.5:1, including the muted text on tiles and pills and the disabled Register button.
- **Motion:**
  - Changing category: the new tiles replace the old ones at once, never leaving the grid blank, and settle in from half opacity (220 ms, 8 ms stagger). Pages in Administrar fade in only when you switch tabs; filters and toggles inside a page update it in place.
  - Queue changes: an order slides in when it's added (380 ms). The others slide to their new place (420 ms). An order that changes status gets a ring and a pop on its badge (≈ 900 ms). A removed order fades out (320 ms).
  - Toast: slides and fades in over 250 ms. The undo bar counts down 8 s. Every status change shows a toast with Deshacer for 5 s. A plain notice that arrives while an Undo is showing stacks above it instead of replacing it.
  - Dialogs and popovers: the backdrop and popovers fade in over 200 ms; dialogs zoom out of the button that opened them (360 ms) and back into it (240 ms).
  - Manager PIN: right PIN shows a check for about 0.7 s, then Administrar opens. Wrong PIN: the card shakes (420 ms) and stays red 1.2 s, then fades back (600 ms); it never blocks typing.
  - Locate-it highlight: a new queue card or a saved Administrar row glows once for 1.4 s, so the eye finds it.
  - Printing: the ticket feeds out of the printer in about 2.2 s.
  - With reduce-motion on, all of it is off. Nothing waits for an animation (the PIN opens Administrar at once), and the undo countdown shows its seconds in the button instead of the bar.

## Relaxed rules

- **UX-04** (animations run 200–500 ms): hover and press feedback on tiles, pills and buttons runs 80–150 ms. `docs/design.md` §8 asks for motion that is "short, never blocking". At a busy counter a 200 ms hover feels slow. Animations that show a change (queue, toast, dialogs) stay at 200–500 ms. The longer ones are on purpose and never block: the printing feed (~2.2 s) is a progress indicator, the 8 s undo bar is a countdown, the status ring (~0.9 s), the locate-it highlight (1.4 s) and the wrong-PIN red (1.2 s + 0.6 s fade) mark something the eye has to find.

## Adopting it in the app (`menu-catalog`)

The app uses shadcn/ui with CSS variables in `src/index.css`. When the client has picked a theme, copy that theme's values from `docs/demo/css/themes/<crisp|warm>.css`:

| Demo token | shadcn variable |
|---|---|
| `--bg` | `--background` |
| `--surface` | `--card`, `--popover` |
| `--ink` | `--foreground`, `--card-foreground`, `--popover-foreground` |
| `--primary` / `--primary-ink` | `--primary` / `--primary-foreground` |
| `--primary-soft` / `--primary-text` | `--accent` / `--accent-foreground` |
| `--ghost-bg` / `--ink` | `--secondary` / `--secondary-foreground` |
| `--line-soft` / `--ink-2` | `--muted` / `--muted-foreground` |
| `--line` | `--border`, `--input` |
| `--focus` | `--ring` |
| `--danger` | `--destructive` |
| `--r-md` | `--radius` |

The status colours, category colours, order-bar colours, focus colours and tile treatment are app-specific. They go into their own variables (`--status-*`, `--bar-*` including `--bar-focus`, `--tile-*`, `--sh-bar`, `--sh-glow`, `--ring-danger`) next to the shadcn ones. Add the chosen font as a local `@fontsource-variable` package so the app works offline. Then remove the other theme's row from the table at the top of this file.

### Desktop behaviour the app must keep

The demo runs in a browser; the app runs in a Tauri webview. Carry these over:

- No browser menu on right-click outside text fields, no text selection outside fields, and the find, print, save, view-source and zoom keys do nothing (`docs/demo/js/app.js`, "A desktop app, not a web page"). In the app, F5 and Ctrl+R are blocked too, because a reload drops the order in progress.
- Dialogs and popovers take focus when they open, keep Tab inside, and give focus back to the button that opened them.
- Registrar shows a busy state (spinner, `aria-busy`) while the backend saves the order.
- Leave out the demo-only text: «Disponible en la versión completa» and the line under Ajustes.
