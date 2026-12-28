# Design brief

The visual style of the order app: **Nítido** (chosen 2026-12-25), in light and dark. The demo in `docs/demo/` keeps the options that weren't chosen, Cálido (`#style=warm`) and Nocturno (`docs/demo/style-options/`), as a record.

## Personality

Custom: a **counter tool**. It should be modern and polished, not a legacy POS. It is used all day at a busy counter by people who aren't technical, so the text is large, the targets are big, the colours are calm, and nothing gets in the way.

| Ingredient | Nítido |
|---|---|
| Base personality | Plain/Neutral: precise business software |
| Typeface | Inter |
| Colour | White and cool greys, deep teal main colour `#0d6e66`. In dark: slate surfaces, lighter teal `#45b8ad` |
| Menu tiles | Flat, 1px border, 4px category stripe on the left, 8px radius |
| Category pills | Rounded rectangles |
| Order bar | Light panel (a slate one in dark), strong teal Register button |
| Focus ring | Teal |
| Shadows | Almost none: a very light one on cards, a medium one under the order bar, on tile hover and on the ticket's paper, a large one on dialogs |
| Radius | 4 / 8 / 12 |
| Icons | Lucide |
| Images | None. Category colour does the work; no food photos |

### Light and dark

One design with two sets of colours. Type, sizes, spacing, radius and layout never change between them, and a colour keeps its meaning: teal is the main action or the selected thing, amber a warning, red danger. A sun/moon button in the header switches. Light is the default, the choice is remembered on the laptop, and the operating system's setting isn't followed.

## Audience and goal

Receptionists at the counter, on a laptop at 1366×768 or 1920×1080, all in Spanish (es-BO). Main action: register an order in a few taps, then move it along the queue. A manager uses the same app, behind a PIN, to manage the menu, prices and categories.

```tokens
personality: custom — counter tool (Nítido, plain-neutral, light and dark)
font-families: Inter, ui-monospace, Consolas
icon-pack: lucide
type-scale: 12 14 16 18 20 24 28
spacing-scale: 2 4 8 12 16 24 32 40 48
palette: light primary #0d6e66, grey #556371, ink #16202a, bg #f3f5f7, surface #ffffff, danger #c4302b, warning #c27a00, success #1f9d57; dark primary #45b8ad, grey #a0adba, ink #eef2f6, bg #0e131a, surface #161d26, danger #c93339, warning #f5b52e, success #2fae62
radius: 4 8 12 999
shadows: light sm 0 1px 2px rgba(16,32,42,.05); md 0 4px 12px rgba(16,32,42,.07); lg 0 16px 40px rgba(16,32,42,.18) — dark sm 0 1px 2px rgba(0,0,0,.25); md 0 6px 18px rgba(0,0,0,.25); lg 0 20px 50px rgba(0,0,0,.25)
relax: UX-04
```

## Tokens in detail

Every size is in `rem` on a root font size that scales with the window: `clamp(16px, calc(11.1px + 0.36vw), 18px)`. That is 16px at 1366 wide (and below) and 18px at 1920, so body text is never under 16px and the small caps labels never under 12px. The px values above are at 16px.

- **Type scale** (rem): 0.75 / 0.875 / 1 / 1.125 / 1.25 / 1.5 / 1.75.
  - 0.75 is used only for small caps labels (category name on a tile, the status badge, *Siguiente* and *Terminados* in the queue, the headings of the tables and the weekdays of the calendar), the version number, and *Agotado* on a tile narrower than 11rem, where 0.875 doesn't fit next to the price.
  - Body and buttons use 1. The order screen's titles use 1.25; a page title in Administrar uses 1.5. Kitchen notes and error messages use 1, never smaller.
  - Tile names snap to 1.5, 1.25 or 1.125 by tile height, and the price sits one step below (1.125 or 1). Tiles are never shorter than 108px at 16px root (a two-line name, the price and the category label); with more items the grid scrolls instead of shrinking the text.
  - Weights: 400 for text, 600 for labels and buttons, 700 for names, prices and headings. 800 only for the Register total and order numbers.
  - Numbers are tabular wherever they line up (prices, totals, order numbers).
- **Spacing scale** (rem): 0.125 / 0.25 / 0.5 / 0.75 / 1 / 1.5 / 2 / 2.5 / 3. The 2.5 step is the inset for text after a leading icon or the "Bs" prefix.
- **Control height:** 2.5rem for buttons and fields, 3rem for large buttons, 3.25rem in the order bar, so the input, the order chips and Register line up. The other controls of the bar are 2.5rem high too: *Para comer aquí* / *Para llevar*, *Vaciar*, *Descartar*, and the −, + and note buttons, which are 2.25rem wide so that a line stays short.
- **Status colours** (`bg / text / dot`). The meaning is the same in both:

  | Status | Colour | Light | Dark |
  |---|---|---|---|
  | Nuevo | blue | `#e1eefc / #1b4d8c / #3b82d6` | `#223348 / #9cc8fb / #60a5fa` |
  | Preparando | amber | `#fff0d3 / #774900 / #df9a12` | `#3a3527 / #f7c45e / #f5b52e` |
  | Listo | green | `#dcf3e5 / #11623c / #1f9d57` | `#1e3a34 / #8ce9ae / #4ade80` |
  | Entregado | grey | `#eef1f4 / #56626e / #98a3ae` | `#28303a / #aab6c3 / #7d8a99` |
  | Anulado | red | `#fde4e3 / #9f2428 / #d64b4b` | `#362930 / #fca5a5 / #f87171` |

- **Category colours.** The manager picks one per category. The database stores the name, so each theme uses its own shade. The category's name is always next to the colour.

  | Name | Light | Dark |
  |---|---|---|
  | `orange` | `#e07a1f` | `#f0954a` |
  | `red` | `#d64545` | `#ec6a6a` |
  | `mustard` | `#c99a06` | `#e0b83a` |
  | `brown` | `#8c5a3c` | `#b98563` |
  | `blue` | `#2f80c9` | `#5aa5ea` |
  | `purple` | `#9a5bd0` | `#b98be6` |
  | `green` | `#1f9d77` | `#3fc096` |
  | `pink` | `#d9468f` | `#ee74ae` |

- **Star, switch and toast** (`--star`, `--switch-*`, `--toast*`): shapes are at least 3:1 on what is behind them, so the star and the switch's off state are darker than in the demo. The toast is dark on light and light on dark.
- **Dish tiles** (`--tile-tint*`): in light a tile is a plain card with its category's stripe. In dark it also takes 15% of the category's colour, and its border 32%, through the `tile` utility in `index.css`. `src/theme.test.ts` checks the text on each of the eight tints. *Agotado* is a tag in the card's colour with a border, in the normal text colour, so the reason a tile doesn't respond is easy to find.
- **Order bar** (`--bar*`): in dark it is one step lighter than the cards, so it stands out from the menu. Its lines always have the same height (two rows, or one in a short or narrow window), so the tiles don't move while dishes are added. `--bar-line` is the background of a dish's line, `--bar-button*` its − and + buttons, and `--bar-off*` Registrar while there is nothing to register. The row above the lines says how many are out of view, or, in the danger text colour, which dish keeps the order from being saved.
- **What can only be read** (an order that changed while it was being edited) uses the muted text colour, never opacity: a faded text falls below 4.5:1. Its buttons are left out.
- **Today's orders** (`--panel`): the column behind the cards.
- **Queue cards:**
  - The row of actions has the next step (2.75rem high, as wide as it can be) and **⋯** next to it. *Editar* stays one row above, away from both.
  - Only *Registrar* is solid teal. The next-step buttons are outlined, and the one of the *Siguiente* card has the soft teal (`--accent`).
  - *Siguiente* is a small caps tag in solid teal on the card's top edge, and that card has a teal border.
  - There is 0.75rem between cards, 1.5 between status groups and 2 above *Terminados*. In a search there are no groups.
  - While an order is being edited, the buttons of its card have the muted background and text at full opacity, so they can still be read.
  - Finished cards are smaller: no background, shadow or dishes, muted text, and the reason, or how long ago it was delivered, with **⋯** at the right of that line. There it has no border and doesn't make the card taller, but it is still 2.75rem to click. Its only entry is *Ver ticket*. A cancelled one has its name crossed out. In a search they are full size, with their dishes, except the ones undone at registration.
  - *Terminados* is a small caps heading in the same list.
- **PIN pad** (`--pin-wrong`, `--pin-right`): the card's whole background after a PIN, a 14% tint of the danger and the success colour. The result is always written too. In short windows (the `short` variant in `index.css`) the pad drops its padlock and its keys go from 60 to 48px, so all of it stays in view.
- **Danger:** `#c4302b` in light and `#c93339` in dark, with white text (5.5:1 and 5.2:1). Error messages use the text version, `#b02a25` and `#ff9090`.
- **Focus:** a solid 3px outline, 2px off the control, in `--ring` (3:1 or more on every surface). The gap is transparent, so it works on any background. The toast uses its own text colour.
- **Field borders** (`--input`) are darker than other lines, 3:1 or more, so an empty field is easy to find.
- **Disabled buttons whose text is still read** (*Hoy* while today is in view, *Cerrar* while a PDF is saved, those of an order being edited) have the muted background and text at full opacity (`READABLE_DISABLED` in `button.tsx`). The usual 50% leaves the text at about 3.3:1 in light.
- **Busy buttons** (`aria-busy`) keep their full colour, because their text is the progress message.
- **Placeholders** use the muted text colour (`--muted-foreground`, 5.3:1 or more), because the searches have no other label.
- **Ticket paper** (`--paper`, `--paper-foreground`): the system monospace font (Consolas on Windows), 0.875rem, on an off-white receipt as wide as its lines: 48 characters for 80 mm paper and 32 for 58 mm. It's a preview of the printed talonario, not an app surface, so its two colours are the same in light and dark. It has only what a receipt printer can print: one ink, bold, and hyphens for the rules. *ANULADO* is a printed line, not a stamp.
- **Ticket dialog:** the paper on a muted background at the left, and its status, width and buttons at the right, or below it in a narrow window. Only the paper scrolls. While the file is written, its button says *Guardando PDF…* with a spinner. What happened is said below it, because toasts are under the backdrop of a dialog: saved or failed, in semibold with an icon.
- **Calendar** (*Talonarios* and *Reservas*): one month in a popover, 2.5rem per day, the week from Monday. The chosen day is solid teal, today has a teal border, and the days after the last one that can be chosen (today, or a year ahead in *Reservas*) are disabled, in the muted colour and a normal weight. There is 0.25rem between days, so that the chosen one and today don't merge; in short windows only between columns, so that six weeks fit. Its days are one stop for Tab: the arrows move by day and week, and PageUp and PageDown by month.
- **Talonarios:** *Emitido* has the colours of *Listo*, and *Anulado* its own. The total of a cancelled order is muted and crossed out, because nobody paid it. The check of the numbers is a line in the success text colour, or a box in the warning colours that says which are missing and what to do.
- **Header:** *Reservas* is an outlined button before *Administrar*. While its screen is open it has a teal border, the soft teal background and its text. The number of today's reservations still to come is in the colours of *Nuevo*, 1.5rem high, and isn't there when it is 0.
- **Reservas, the day:**
  - *Nueva reserva* is the only solid teal button. The buttons of the day and *Horario* are outlined, like the ones of each row.
  - *Almuerzo* and *Cena* are two headings of 1.125, each with its hours next to it and its totals, muted, at the right. Below is a table like the one of *Talonarios*, or a card with one muted line when there is nothing.
  - A row has the time in bold, and the customer in semibold with the phone number, who took it and the note below. Texts are never cut: they wrap and the row grows. Under 1024px wide, people and tables go below the customer. In the results of a search, the date of the calendar is in bold, with the time and the shift muted below it, and which night it is for one after midnight.
  - The statuses use the colours that already mean the same: *Reservada* those of *Nuevo*, *Llegó* those of *Listo*, *No vino* those of *Entregado* and *Cancelada* those of *Anulado*. The rows of the last two have muted text.
  - ***Fuera de horario*** is a tag in the warning colours below the status. A day with its own hours says so in semibold above the groups, with a clock: it is information, not a warning.
- **Form of a reservation:** one column, except the day and the time, which are side by side.
  - What is read back to the customer (the date in full, the time and the shift) is 1.125 bold on the soft teal, right below them. It is the most visible thing in the form after its button.
  - The tables are chips with the name in semibold and the seats, 2.5rem high. A chosen one has a teal border and the soft teal, like the other choices of the app. Below them, one line says whether everyone fits, in the success or the warning text colour.
  - A table that was taken, or a shift without any, is a box in the warning colours above the chips. The errors that stop the form are at their field, in the danger text colour.
  - Its calendar opens at the side of the button, where it can use the whole height of a small window.
- **Hours of lunch and dinner,** the same for one day and in *Ajustes*: a switch with the name of the shift, and below it two short fields, *Desde* and *Hasta*. While it is off, a muted line takes the place of the fields.
- **Contrast:** every text/background pair is at least 4.5:1, including the muted text on tiles and pills and the disabled Register button.
- **Motion:**
  - Changing category: the new tiles replace the old ones at once, never leaving the grid blank, and settle in from half opacity (220 ms, 8 ms stagger). Pages in Administrar fade in only when you switch tabs; filters and toggles inside a page update it in place.
  - Queue changes: an order slides in from the right when it's added (380 ms), with its full height from the start. The others slide to their new place (420 ms). An order that changes status gets a ring and a pop on its badge (≈ 900 ms). A removed order fades out (320 ms). While searching, cards don't slide.
  - Toast: slides and fades in over 250 ms. The undo bar counts down 8 s after registering or emptying the bar, and 5 s after a status change, of an order or of a reservation. Each of the three has its own message, and they stack above the order bar with the status change on top. A plain notice goes above them instead of replacing one. A newer status change replaces the one before.
  - Dialogs and popovers: the backdrop and popovers fade in over 200 ms; dialogs zoom out of the button that opened them (360 ms) and back into it (240 ms).
  - Manager PIN: right PIN shows a check for about 0.7 s, then Administrar opens. Wrong PIN: the card shakes (420 ms) and stays red 1.2 s, then fades back (600 ms); it never blocks typing.
  - Locate-it highlight: a new queue card, a saved reservation or a saved Administrar row glows once for 1.4 s, so the eye finds it.
  - Printing: the ticket feeds out of the printer in about 2.2 s.
  - With reduce-motion on, all of it is off. Nothing waits for an animation (the PIN opens Administrar at once), and the undo countdown shows its seconds in the button instead of the bar.

## Relaxed rules

- **UX-04** (animations run 200–500 ms): hover and press feedback on tiles, pills and buttons runs 80–150 ms. `docs/design.md` §8 asks for motion that is "short, never blocking". At a busy counter a 200 ms hover feels slow. Animations that show a change (queue, toast, dialogs) stay at 200–500 ms. The longer ones are on purpose and never block: the printing feed (~2.2 s) is a progress indicator, the 8 s and 5 s undo bars are countdowns, the status ring (~0.9 s), the locate-it highlight (1.4 s) and the wrong-PIN red (1.2 s + 0.6 s fade) mark something the eye has to find.

## Where it lives in the app

- **Colours and shadows:** `src/index.css`. `:root` holds the light values and `.dark` the dark ones. shadcn's names are used where one fits (`--primary`, `--card`, `--muted-foreground`), and ours for the rest (`--warning-*`, `--success-*`, `--status-*`, `--category-*`).
- **Radius and font:** the `@theme` block of the same file. Inter comes from `@fontsource-variable/inter`, so the app needs no internet.
- **Controls:** `src/components/ui/`. Size, hover and focus are set there, not where they are used.
- **Switch:** `src/lib/theme.ts` and `src/components/ThemeToggle.tsx`.

**To add a colour:** give it a name that says what it is for, add its value to both `:root` and `.dark`, map it in `@theme inline`, and add its text/background pair to `src/theme.test.ts`. Components only use the names; `src/rawColors.test.ts` fails on a raw colour.

### Desktop behaviour

In place (`src/lib/desktopBehavior.ts` and `src/index.css`): no browser menu or text selection outside fields, and the browser's find, print, save, view-source, zoom and reload keys do nothing. Reload still works in development builds.

Later changes must keep:

- Dialogs and popovers take focus when they open, keep Tab inside, and give focus back to the button that opened them.
- Registrar shows a busy state (spinner, `aria-busy`) while the backend saves the order.
- Leave out the demo-only text: «Disponible en la versión completa» and the line under Ajustes.
