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
| Shadows | Almost none: a light one on hover, one on dialogs | Light, warm-tinted shadows on tiles and the bar |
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
palette: crisp primary #0d6e66, grey #556371, ink #16202a, bg #f3f5f7; warm primary #b8482a, grey #6b5c50, ink #2b211a, bg #f6efe4, bar #2b211a
radius: 4 8 12 16 999
shadows: crisp sm 0 1px 2px rgba(16,32,42,.05); md 0 4px 12px rgba(16,32,42,.07); lg 0 16px 40px rgba(16,32,42,.18) — warm sm 0 1px 2px rgba(74,45,20,.06); md 0 4px 14px rgba(74,45,20,.10); lg 0 16px 40px rgba(43,33,26,.22)
relax: UX-04
```

## Tokens in detail

Every size is in `rem` on a root font size that scales with the window: `clamp(14px, calc(6.4px + 0.56vw), 17.5px)`. That is about 14px at 1366 wide and 17.5px at 1920. The px values above are at 16px.

- **Type scale** (rem): 0.75 / 0.875 / 1 / 1.125 / 1.25 / 1.5 / 1.75.
  - 0.75 is used only for small caps labels (category name on a tile, the status badge).
  - Body and buttons use 1. Tile names use 1.5. The screen title uses 1.25.
  - Weights: 400 for text, 600 for labels and buttons, 700 for names and prices.
  - Numbers are tabular wherever they line up (prices, totals, order numbers).
- **Spacing scale** (rem): 0.125 / 0.25 / 0.5 / 0.75 / 1 / 1.5 / 2 / 2.5 / 3. The 2.5 step is the inset for text after a leading icon or the "Bs" prefix.
- **Control height:** 3.25rem in the order bar, so the input, the order chips and Register line up.
- **Status colours** (`bg / text / dot`). The two themes use their own tints, but the meaning is the same:

  | Status | Colour | Nítido | Cálido |
  |---|---|---|---|
  | Nuevo | blue in Nítido, paprika in Cálido | `#e1eefc / #1b4d8c / #3b82d6` | `#fbe0d3 / #93361b / #d0532d` |
  | Preparando | amber | `#fff0d3 / #774900 / #df9a12` | `#fcefca / #7a5000 / #dc9d00` |
  | Listo | green | `#dcf3e5 / #11623c / #1f9d57` | `#dbefdc / #22653a / #39985a` |
  | Entregado | grey | `#eef1f4 / #56626e / #98a3ae` | `#ede7df / #675b51 / #a5978a` |
  | Anulado | red | `#fde4e3 / #9f2428 / #d64b4b` | `#f7dfdc / #962b26 / #cc5048` |

- **Category colours** (the manager picks one per category): `#e07a1f` orange, `#d64545` red, `#c99a06` mustard, `#8c5a3c` brown, `#2f80c9` blue, `#9a5bd0` purple, `#1f9d77` green, `#d9468f` pink.
- **Danger:** `#c4302b` in Nítido, `#b3261e` in Cálido, with white text (5.5:1 and 6.5:1).
- **Ticket paper:** the system monospace font (Consolas on Windows) on an off-white receipt, 80 mm wide. It's a preview of the printed talonario, not an app surface.
- **Contrast:** every text/background pair is at least 4.5:1, including the muted text on tiles and pills and the disabled Register button.
- **Motion:**
  - Changing category: the new tiles replace the old ones at once, never leaving the grid blank, and settle in from half opacity (220 ms, 8 ms stagger). Pages in Administrar fade in only when you switch tabs; filters and toggles inside a page update it in place.
  - Queue changes: an order slides in when it's added (380 ms). The others slide to their new place (420 ms). An order that changes status gets a ring and a pop on its badge (≈ 900 ms). A removed order fades out (320 ms).
  - Toast: slides and fades in over 250 ms. The undo bar counts down 8 s.
  - Printing: the ticket feeds out of the printer in about 2.2 s.
  - With reduce-motion on, all of it is off.

## Relaxed rules

- **UX-04** (animations run 200–500 ms): hover and press feedback on tiles, pills and buttons runs 80–150 ms. `docs/design.md` §8 asks for motion that is "short, never blocking". At a busy counter a 200 ms hover feels slow. Animations that show a change (queue, toast, dialogs) stay at 200–500 ms. The two longer ones are on purpose: the printing feed (~2.2 s) is a progress indicator, and the 8 s undo bar is a countdown, not decoration.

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

The status colours, category colours, order-bar colours and tile treatment are app-specific. They go into their own variables (`--status-*`, `--bar-*`, `--tile-*`) next to the shadcn ones. Add the chosen font as a local `@fontsource-variable` package so the app works offline. Then remove the other theme's row from the table at the top of this file.
