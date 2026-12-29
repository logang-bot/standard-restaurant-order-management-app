# Design

## Context

See proposal.md for the motivation and the specs for the behavior. What shapes the approach, on 2026-12-28:

- **The drawings** are *Pedidos screens* in the design project, version `1798495366-b798`. The look is one stylesheet, `ds/elegant/pilot.css`, over the drawings of Nítido. Its values are copied in §2, because the drawings can still change.
- **Colours already have names.** Every colour of the app is a variable in `src/index.css`, with the same names in light and dark. `src/theme.test.ts` checks the contrast of each pair and `src/rawColors.test.ts` refuses a raw colour in a component. Most of the look changes in one place.
- **Weights and corners don't.** Around 100 lines in 50 files say `font-semibold`, `font-bold` or `font-extrabold`, and 56 say a radius.
- **The bar is always in the page** and its height never changes, so the tiles don't move. `TileGrid` measures its space with a `ResizeObserver` and fits the tiles to it.
- **`useSecondClick`** discards the second click of a double click when it lands on another button. With tiles that move, it would discard the second tap on a dish.
- **Five files that have to change are over 250 lines:** `OrderView.tsx` (434), `OrderBar.tsx` (361), `SettingsScreen.tsx` (360), `ItemsScreen.tsx` (319) and `ui/form.tsx` (306).
- **The content security policy** only allows files of the app, so the fonts have to be inside it.

Measured on this laptop, in WebKitGTK 2.54:
- It supports `backdrop-filter`, `color-mix` and `inert`.
- Jost has tabular figures. Cormorant Garamond has old-style ones unless lining figures are asked for: *500 ml* and *#12* look uneven without them.
- A name of two lines at 20px in Cormorant fits in the smallest tile (151 by 108px) with its category and price.
- *Pedidos de hoy* at the drawn 30px is 290px wide, in a column with 309px. Its count doesn't fit next to it.

## Goals / Non-Goals

**Goals:**
- The app can be used after each group of tasks, even if some screens still have parts of the old look.
- What is drawn, except where a spec or the contrast says otherwise. Each exception is in §2 or §3.
- The rules of an order stay where they are: `lib/draft.ts` and `DraftProvider` decide what is in the bar. The new code only decides whether it is in view and where.

**Non-Goals:**
- Two looks to choose from. Elegante replaces Nítido.
- Reproducing `pilot.css`. It overrides the drawings with `!important`; the app sets the same values in its own tokens and controls.

## Decisions

### 1. `DESIGN.md` first

It is rewritten before any code, because the design hooks check the styles against it.

- **Name:** Elegante. Custom personality, a counter tool with a serious and elegant look.
- **Type scale:** 12 13 14 16 18 19 20 22 24 28 30, in `rem`. New: 13 for notes, 19 for the title of a dialog, 22 for the title of a panel, 30 for the title of a page.
- **Typefaces:** Cormorant Garamond only for headings, with the titles of the dialogs. Names of dishes, order numbers and the rest are in Jost. *(2026-12-28)* The stylesheet of the drawings asks for Cormorant in the three, but another of its rules puts Jost everywhere, so nobody had seen it. The user compared both. At the same size Cormorant looks smaller and thinner, and the name of a dish is read in a hurry.
- **Weights:** headings 300, dialog titles, labels, names of dishes and order numbers 500, buttons and text 400.
- **Radius:** 6, 12, 20, 28 and full (`sm`, `md`, `lg`, `xl`). Fields 12, cards and tiles 20, dialogs and the bar 28, buttons and chips full. The drawings also have 14, 18, 24 and 30, which become the nearest of these.
- **Shadows:** sm `0 1px 3px rgba(88,66,20,.06)`, md `0 10px 28px rgba(88,66,20,.09)`, lg `0 30px 70px rgba(40,28,6,.22)`. In dark, those of today.
- **Relaxed rules:** UX-04 as today and TYPO-08 for headings only. The texts under 16px are the ones that the `app-shell` spec lists.

### 2. The colours

| Name | Light | Dark |
|---|---|---|
| `background` / `foreground` | `#f8f4ec` / `#171410` | `#0f0e0c` / `#f4eee2` |
| `card`, `bar` | `#fffdf9` | `#181613` |
| `panel` | `#fffdf9` | `#141210` |
| `popover` | `#fffaf1` | `#1c1915` |
| `primary` / `primary-hover` (text and lines) | `#7a5c1c` / `#5f4713` | `#d9bb78` / `#e8cf93` |
| `secondary` / `secondary-hover` | `#f1e9db` / `#e9dfcc` | `#27231c` / `#322d24` |
| `muted` / `muted-foreground` | `#f2ede4` / `#665d52` | `#201d18` / `#b3a995` |
| `accent` / `accent-foreground` | `#f4e8ca` / `#4d3a0d` | `#332b18` / `#f0dca8` |
| `border`, `bar-border` | `#e8dfcd` | `#332e24` |
| `input` / `ring` | `#8d8270` / `#7a5c1c` | `#7b7260` / `#d9bb78` |
| `overlay` | `rgba(23,20,16,.26)` | `rgba(0,0,0,.5)` |
| `bar-line` / `bar-button` / its hover | `#f3eee3` / `#fffdf9` / `#f1e9db` | `#26221b` / `#2d2920` / `#3a3428` |
| `bar-off` / `bar-off-foreground` | `#eee8dc` / `#665d52` | `#26221b` / `#b3a995` |
| `toast` / hover / `toast-foreground` | `#171410` / `#2a251e` / `#f8f4ec` | `#f4eee2` / `#e6dfd0` / `#0f0e0c` |
| `pin-wrong` / `pin-right` | `#f7ded5` / `#e0eddb` | `#341d1a` / `#1f2e20` |
| New: `gold-1`, `-2`, `-3` / `gold-edge` / `gold-foreground` | `#f1e0b4`, `#d8b56a`, `#c9a152` / `#a9822f` / `#171410` | the same |
| New: `choice-1`, `-2` (a chosen option) | `#eddcb7`, `#f6ecd7` | `#705f3b`, `#463c28` |
| New: `soft-1`, `-2`, `-3` (other buttons) / `soft-edge` | `#fcefe8`, `#fbf4e0`, `#eeeef9` / `rgba(160,124,48,.3)` | `#2e241f`, `#2b2618`, `#22212d` / `rgba(230,200,130,.26)` |
| New: `wash-1`, `-2`, `-3` (header, page titles) | `#f6e3d3`, `#f7ecd2`, `#e6e6f1` | `#2b201a`, `#2a2416`, `#1e1d27` |
| New: `glass` / `glass-edge` | `rgba(255,250,241,.88)` / `rgba(255,255,255,.85)` | `rgba(34,30,23,.88)` / `rgba(255,236,190,.22)` |

- **Statuses,** light (`bg / text / dot`): Nuevo `#e4e8f4 / #33436e / #8796c4`, Preparando `#f8ead0 / #6d4a0b / #cf9f45`, Listo `#e2eddf / #2f5434 / #7ba57f`, Entregado `#efebe4 / #665d52 / #b0a797`, Anulado `#f6e0dc / #8a2f2a / #c9847c`.
- **Categories,** light: orange `#d9a273`, red `#cf8f8a`, mustard `#cbb06a`, brown `#a98c74`, blue `#8fa9c6`, purple `#ab98c2`, green `#8fb09b`, pink `#d39bb0`.
- **As today:** the statuses and categories in dark, danger, warning and success, and the paper of the ticket. The drawing doesn't change them, and they pass on the new surfaces.
- **Background of the entry screens** (`entry`): the two radial gradients of `pilot.css`, over `#d9cdb8` in light and `#16130f` in dark.
- **`primary-foreground` goes away.** `#171410` on `#7a5c1c` is under 3:1. What was solid `primary` (the main button, *Siguiente*, the count on a tile, the chosen day, the dots of a PIN) is `gold` with `gold-foreground`. `primary` stays for text, lines and the focus ring.

**Corrections to the drawing,** all measured. With them, every pair of `src/theme.test.ts` passes in both themes; the lowest text is 4.58:1.

| Piece | As drawn | In the app |
|---|---|---|
| Glass | 62%: muted text is 2.6:1 over a dark message | 88%: 4.55:1 or more over black and over white |
| Main button | Pale gold, 1.1 to 1.8:1 on the card, almost the same as a chosen option | The drawn `gold`, deeper, with a `gold-edge` border (3.2:1 or more) |
| Star, light | `#c9a152`, 2.4:1 | `#a9822f`, 3.5:1 |
| Star that isn't chosen, light | Muted at 62%, 2.75:1 | `muted-foreground`, 6.4:1, as today |
| Switch, on and off | Gold track and grey knob, 1.9:1 each | Light: `#8a6a24` and `#8d8270`. Dark: `#a07c2c` and `#7b7260`. White knob in both |
| Mark of the chosen section, dark | Gold at 55%: its text is about 3:1 | `choice`, like any chosen option |
| Price and category on a tile | In the text colour | The same. Muted would be 2.8:1 on dark mustard |
| Sold-out tile | Its colour, with muted text: 2.2:1 in dark | A plain `muted` background, as today: 5.5:1 or more |
| Text on a chosen option, dark | Muted for the number of dishes: 2.66:1 | Only `foreground` and `accent-foreground` go on `choice`. Gold text would be 3.34:1 |

- *Alternative:* keep the glass at 62% and use only the text colour on it. Errors in red would still be 2.6:1.
- *Alternative:* keep the drawn colours and lower the limits of the test. The specs ask for 4.5:1, and the counter is used in any light.

### 3. Other departures from the drawings

- **The header stays in view over *¿Quién está atendiendo?*,** as `access-control` asks: it has the connection and the backup warning. The background goes inside the area below the header, and not in the dialog.
- ***Productos* keeps the colour of each category.** `menu-catalog` says that an item shows it.
- **The bar says how many lines are out of view,** and below the dishes its lines wrap and scroll down as today. A mouse wheel doesn't scroll sideways, and the drawing hides the scrollbar.
- **The bar also appears with only a name** (`!isEmpty(draft)`), and not only with a dish.
- **The title of *Pedidos de hoy* is 22px,** so that its count fits next to it.
- **Headings are in Cormorant Garamond,** where the drawings show Jost by mistake (§1).
- **Errors and long explanations are aligned to the left.** The stylesheet of the drawings puts every paragraph of a dialog in the middle. An error belongs next to its field, and a question with several paragraphs, such as the one of a restore, is hard to read like that.
- **In a short window the two buttons of a form are side by side,** so that more of the form is in view. At 800×600 they took a quarter of it.
- **The red button is as round as the others.** The drawing leaves it at 12px.
- ***Mesas* has an armchair and *Ajustes* a gear.** Lucide has no dining table, and the drawing gives *Ajustes* the icon of *Administrar*.
- **The bar below the dishes keeps its three columns,** where the drawing has two rows. Its lines wrap and scroll down, so they need the height of two of them.
- **The buttons of a line are 34px circles, as drawn, with 40px to tap.** They are 40 by 36px today, and a finger needs it.
- **The side ticket has its title, *Pedido*,** as drawn. The text is the one that the bar already had above its lines.

### 4. Where the bar is

One `<form>`, placed by the grid of the order view:

```
from 1280px   'menu bar today'                 narrower   'menu today'
                                                          'bar  today'
```

- **`OrderArea`** is the element in the area `bar`, and `useOrderInView` decides whether it is open: `!isEmpty(draft) || waiting > 0`, or the name field has the focus. Changing to another window doesn't count as leaving the field. Closed, it takes no space and is `inert`, but the form stays in the page.
- **A media query and not a script,** so crossing 1280px moves the same element: nothing typed is lost and the focus stays.
- **It opens in two parts.** Its column takes its width (20rem) at once, so `TileGrid` fits the tiles once. Then the ticket slides in inside it (420ms). It closes at once, because the tiles take its place.
- **When it closes with something left that nobody sees,** a *Para llevar* or a name of only spaces, that draft gives way to a new one. Otherwise the next order would start with it.
- **Focus on the name after a search** needs the bar open first, so that dispatch goes in `flushSync`.
- **Inside,** `order-bar` gets an arrangement for the side: name, service, count, lines and button, one below the other, and the lines take what is left. Below the dishes it has the two of today, and one more for a strip between 36 and 44rem, as in a window of 1024px: the button goes next to the lines and not below them. The strip is then 182px tall and not 242.
- **The tiles are fitted before the browser paints** (`flushSync` in the `ResizeObserver` of `TileGrid`). Without it they are seen for a frame with the columns that they had, squeezed.
- **The note of a line opens at its left** when the order is at the side, over the dishes. Above the line it would cover the order.
- *Alternative:* animate the width, as drawn. The tiles would be fitted on every frame and change columns halfway.
- *Alternative:* two bars, one for each place. Each has its own focus and text being typed.
- *Alternative:* always in view (option A of the drawings). The tiles would never move. The user chose the one that appears.

### 5. Taps while the tiles move

`useSameSpot`, in `src/components/orders/`, remembers the last press and where it was. When the bar opens or closes, for one second it takes every press and click within 8px of there before anything else gets them. If a tile opened the bar, the click adds that dish again. Otherwise it does nothing.

- **It only acts when a press of the pointer made the bar open or close,** and a press that it takes also takes its click.
- **It listens on `window`, in the capture phase,** so it comes before `useSecondClick`, which listens on `document`.
- **It takes `pointerdown` and `mousedown` too.** The name field can be under the pointer, and it would take the focus.
- **Clicks without a pointer don't count** (`detail` is 0): those of the keyboard go to what has the focus.
- *Alternative:* keep the tiles still until a second after the last tap. The ticket would cover the last column meanwhile, and a second tap there would press the ticket.

### 6. Glass

A `glass` utility: `--glass`, `backdrop-filter: blur(22px) saturate(180%)` with its prefix, and the edge. Inside `@supports`; without it, the surface is `popover`, opaque.

- **Only dialogs and the cards of the entry screens.** Popovers, menus and messages are opaque: they open often, over text.
- **Fields inside have their own background** (`card`), so their edges keep 3:1.
- **If it isn't smooth,** the dialog opens opaque and gets the blur when its animation ends. If it still isn't, dialogs are opaque on every laptop. It is measured in group 2, before anything depends on it.
- **Measured on 2026-12-28: neither step was needed.** The production build in WebKitGTK 2.54, in a real window of 1920×1080 on this laptop (Intel UHD 630), with six dishes in the bar and the queue in view, 20 times. While a dialog opens or closes no frame takes more than 34ms (0 of 895, median 16ms). The frame of the click itself, before anything moves, takes about 55ms, also without the blur. In Nítido it took 45.

### 7. The header

`theme, user, warnings | title | Reservas, Administrar`, in a grid of `1fr auto 1fr` and in that order in the page, so Tab follows what is seen.

- **Under 1536px the warnings go on a row of their own below.** At 1366px the one about the backups doesn't fit next to a name longer than *Ana Quispe*, and the drawing leaves 12px before the title. At 1920px they are next to the user.
- **Under 1024px** the title is 20px and the name of the user is cut at 5rem. Measured on 2026-12-28 at 800, 1024, 1280, 1366 and 1920px with a name of 40 letters and both warnings: every button is in reach and nothing is on top of the title. At 800px the title is 44px left of the middle, because what is at its right is wider.
- **The list of users** opens from the left edge now.

### 8. Fonts and numbers

`@fontsource-variable/jost` and `@fontsource-variable/cormorant-garamond`, imported in `main.tsx` like Inter was. The Latin files are 26 and 39 KB; Inter's was 49.

- **`font-serif` always asks for lining figures,** in the theme and not in each use.
- **The new sizes have names** (`text-note`, `text-dialog`, `text-section`, `text-brand`, `text-page`), registered in `src/lib/utils.ts`. Without that, `cn` takes them for colours and drops them when a text colour follows. The controls import `cn` from there too.
- **Amounts and numbers that line up** are in Jost with `tabular-nums`, as today.
- **`font-bold` and `font-extrabold` go away,** except in the paper of the ticket. A test keeps them out.

### 9. Files

Pure moves first, with every test as it is. Then the change.

| Today | After |
|---|---|
| `src/index.css` | `index.css` (base and utilities), `styles/theme.css` (the values of the colours and shadows), `styles/tokens.css` (their names in Tailwind, fonts, sizes and radii), `styles/motion.css` |
| `orders/OrderView.tsx` | `OrderView`, `MenuArea`, `OrderDialogs`, `useMenuView`, `useQueueView`, `useRegister` (with `useSentFrom`, `useSayDone` and `useUndoRegistration`), `useUndoNotices`, `lib/menuPills.ts` |
| `orders/OrderBar.tsx` | `OrderBar`, `BarSummary`, `BarLines`, `CustomerField`, `ServiceChoice`; new `OrderArea`, `useOrderInView`, `OrderHint`, `useSameSpot` |
| `ui/form.tsx` | `form.tsx`, `form-dialog.tsx`, `pill.ts` |
| `settings/SettingsScreen.tsx` | `SettingsScreen`, `RestaurantName`, `DuplicateWindow`, `OrderOfQueue`, `PinSettings` |
| `menu/ItemsScreen.tsx` | `ItemsScreen`, `ItemTable` |
| `manage/ManageArea.tsx` | `ManageArea`, `ManageNav` |

Three tests read `src/index.css` from the disk (`theme`, `reducedMotion` and `queue`). They get it from one helper, `src/test/styles.ts`, that joins the four files.

## Risks / Trade-offs

- **The restaurant doesn't like it.** The owner of the product decided on 2026-12-28 to build it before showing it, because it is the first design that the restaurant will see → docs/pending-checks.md has it as a pending decision. The bar (group 5) doesn't depend on the colours and can be kept without them.
- **The tiles move once per order,** which the old bar avoided on purpose → §5 for quick taps. Someone who goes for another dish at that moment has to look again.
- **The name can't be typed before the first dish** → A search with no matches still offers it, and an order from a reservation has it.
- **Small and thin text at a busy counter** → Only the texts that the spec lists. The contrast is kept, and docs/pending-checks.md gets a check on the restaurant's laptop.
- **The blur is slow on the restaurant's laptop,** which can't be tried now → §6, and a pending check. Turning it off is one line.
- **Everything changes at once, and it is easy to miss a state** → Each group compares its screens with the drawings, in light and dark. Every state of every screen is drawn there.
- **The drawings change before this is built** → Task 1.2 compares them with §2 and §3 first.

## Migration Plan

Nothing to migrate: no data, no settings. The theme that each laptop remembers (`pedidos.theme`) stays. To go back, install the version before.
