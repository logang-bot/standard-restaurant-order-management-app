# Design brief

The visual style of the order app: **Elegante**, cream and gold, in light and dark (2026-12-28, change `ui-redesign`). It replaced Nítido, the white and teal style of 2026-12-25. The demo in `docs/demo/` keeps the options of that day as a record.

The screens were drawn first in the design project, *Pedidos screens*. Where the app differs from a drawing, the reason is in the design of the change (§2 and §3).

## Personality

Custom: a **counter tool** with a serious and elegant look. It is used all day at a busy counter by people who aren't technical, so the elegance is in the letters, the gold and the soft shapes, and never in small targets, faint text or long animations.

| Ingredient | Elegante |
|---|---|
| Base personality | Serious/Elegant, on a tool that has to be quick to use |
| Typefaces | Cormorant Garamond for headings. Jost for the rest, also the names of dishes and the order numbers |
| Colour | Cream surfaces, near-black brown text, gold. In dark: warm blacks and a lighter gold |
| Menu tiles | A soft wash of the category's colour, no stripe, 20px radius |
| Buttons, pills, choices | Fully round, with a very soft gradient |
| Main button | A gold gradient with a darker gold edge. The only one in view, as far as possible |
| Order bar | A ticket at the side in a wide window, a strip below the dishes in a narrower one |
| Dialogs | Glass: what is behind is blurred and barely shows |
| Focus ring | Gold, 3px |
| Shadows | Warm and light. A large one only on what floats |
| Radius | 6 / 12 / 20 / 28 / full |
| Icons | Lucide |
| Images | None. Category colour does the work; no food photos |

### Light and dark

One design with two sets of colours. Type, sizes, spacing, radius and layout never change between them, and a colour keeps its meaning: gold is the main action or the selected thing, amber a warning, red danger. A sun/moon button in the header switches. Light is the default, the choice is remembered on the laptop, and the operating system's setting isn't followed.

Gold and amber are close. A warning always has its icon, its own soft background and its text, so it isn't told apart by colour alone.

## Audience and goal

Receptionists at the counter, on a laptop at 1366×768 or 1920×1080, all in Spanish (es-BO). Main action: register an order in a few taps, then move it along the queue. A manager uses the same app, behind a PIN, to manage the menu, prices and categories.

```tokens
personality: custom — counter tool (Elegante, serious-elegant, light and dark)
font-families: Jost, Cormorant Garamond, ui-monospace, Consolas
icon-pack: lucide
type-scale: 12 13 14 16 18 19 20 22 24 28 30
spacing-scale: 2 4 8 12 16 24 32 40 48
palette: light primary #7a5c1c, gold #f1e0b4 #d8b56a #c9a152, gold edge #a9822f, grey #665d52, ink #171410, bg #f8f4ec, surface #fffdf9, danger #c4302b, warning #c27a00, success #1f9d57; dark primary #d9bb78, grey #b3a995, ink #f4eee2, bg #0f0e0c, surface #181613, danger #c93339, warning #f5b52e, success #2fae62
radius: 6 12 20 28 999
shadows: light sm 0 1px 3px rgba(88,66,20,.06); md 0 10px 28px rgba(88,66,20,.09); lg 0 30px 70px rgba(40,28,6,.22) — dark sm 0 1px 2px rgba(0,0,0,.25); md 0 6px 18px rgba(0,0,0,.25); lg 0 20px 50px rgba(0,0,0,.25)
relax: UX-04, TYPO-08
```

## Tokens in detail

Every size is in `rem` on a root font size that scales with the window: `clamp(16px, calc(11.1px + 0.36vw), 18px)`. That is 16px at 1366 wide (and below) and 18px at 1920. The px values above are at 16px.

### Type

| Size | Class | Where |
|---|---|---|
| 12 | `text-xs` | Small caps labels: the category on a tile, a status, *Siguiente*, the headings of the tables, the weekdays. The version number, and *Agotado* on a tile narrower than 11rem |
| 13 | `text-note` | *Reservas* and *Administrar* in the header, what a line of the order says below its dish, and the number of products of the strip |
| 14 | `text-sm` | The description of a dialog, secondary labels, the paper of a ticket |
| 16 | `text-base` | Body text, fields, buttons, errors. Never smaller |
| 18, 20, 24 | `text-lg`, `text-xl`, `text-2xl` | Names of dishes and customers, prices |
| 19 | `text-dialog` | The title of a dialog |
| 22 | `text-section` | The title of a panel or of a part of a page, and *Terminados* |
| 28 | `text-brand` | *Pedidos* in the header |
| 30 | `text-page` | The title of a page |

- **Headings** are in Cormorant Garamond, 300, in capitals with 0.14em between letters: they are short. The title of a dialog is 500, because it is small and over glass, with 0.1em.
- **Everything else** is in Jost: 400 for text and buttons, 500 for labels, names of dishes and people, order numbers, prices and what has to stand out. What is read in a hurry is never in Cormorant Garamond, which looks smaller and thinner at the same size. There is no 700 or 800 except on the paper of a ticket, and a test keeps them out.
- **Numbers that line up** (prices, totals, quantities) are in Jost with `tabular-nums`. Cormorant Garamond always asks for lining figures, in the theme: its own are uneven in a title such as *Editar pedido #12*.
- **The five sizes with a name of ours** are registered in `src/lib/utils.ts`. A new one has to be there too, or `cn` takes it for a colour.

### Space and shape

- **Spacing scale** (rem): 0.125 / 0.25 / 0.5 / 0.75 / 1 / 1.5 / 2 / 2.5 / 3. The 2.5 step is the inset for text after a leading icon or the "Bs" prefix.
- **Control height:** 2.5rem for buttons and fields, 2.75rem for the buttons of a dialog, 3rem for large buttons, 3.25rem for *Registrar*.
- **Radius:** 6 for tags, 12 for fields and small boxes, 20 for cards, tiles, tables and popovers, 28 for dialogs and the order bar. Buttons, pills, choices and badges are fully round.
- **Shadows:** `sm` on tables and buttons, `md` on the cards of the queue, the order bar and a tile that is in the order or under the pointer, `lg` on dialogs, popovers and messages.

### Colours

The values are in `src/styles/theme.css`. What each one is for:

- **`primary`** is gold for text, lines and the focus ring. It is never a background, except for the chosen bar of a chart.
- **`bg-gold`** with `gold-foreground` and a `gold-edge` border is what was solid: the main button, *Siguiente*, the count on a tile, the chosen day, the dots of a PIN. The edge is 3.2:1 or more, so that the button is found without its shadow.
- **`bg-soft`** with a `soft-edge` border is every other button, pill and choice.
- **`bg-choice`** with a `gold-edge` border is a chosen option: a pill, a choice, the section of Administrar. Only `foreground` and `accent-foreground` go on it. Muted text falls to 2.7:1 there in dark.
- **`bg-wash`** is the background of the header and of the titles of the pages.
- **`bg-entry`** is the background of the entry screens.
- **`accent`** is a flat soft gold for what is read and not pressed: a tag, a highlight, what is read back to the customer.

**Status colours** (`bg / text / dot`). The meaning is the same in both:

| Status | Colour | Light | Dark |
|---|---|---|---|
| Nuevo | blue | `#e4e8f4 / #33436e / #8796c4` | `#223348 / #9cc8fb / #60a5fa` |
| Preparando | amber | `#f8ead0 / #6d4a0b / #cf9f45` | `#3a3527 / #f7c45e / #f5b52e` |
| Listo | green | `#e2eddf / #2f5434 / #7ba57f` | `#1e3a34 / #8ce9ae / #4ade80` |
| Entregado | grey | `#efebe4 / #665d52 / #b0a797` | `#28303a / #aab6c3 / #7d8a99` |
| Anulado | red | `#f6e0dc / #8a2f2a / #c9847c` | `#362930 / #fca5a5 / #f87171` |

**Category colours.** The manager picks one per category. The database stores the name, so each theme uses its own shade. The category's name is always next to the colour.

| Name | Light | Dark |
|---|---|---|
| `orange` | `#d9a273` | `#f0954a` |
| `red` | `#cf8f8a` | `#ec6a6a` |
| `mustard` | `#cbb06a` | `#e0b83a` |
| `brown` | `#a98c74` | `#b98563` |
| `blue` | `#8fa9c6` | `#5aa5ea` |
| `purple` | `#ab98c2` | `#b98be6` |
| `green` | `#8fb09b` | `#3fc096` |
| `pink` | `#d39bb0` | `#ee74ae` |

**Contrast.** Every text/background pair is at least 4.5:1, and shapes and rings at least 3:1, in both themes. `src/theme.test.ts` checks them, also at each stop of a gradient, on the glass over black and over white, and at the worst point of a tile.

### Controls

- **Buttons:** the main one is gold, the rest are soft, and a quiet one has no background. Text at 400 with 0.025em between letters. Pressing one moves it down 1px.
- **Danger:** `#c4302b` in light and `#c93339` in dark, with white text (5.5:1 and 5.2:1). Error messages use the text version, `#b02a25` and `#ff9090`.
- **Focus:** a solid 3px outline, 2px off the control, in `--ring`. The gap is transparent, so it works on any background. A message uses its own text colour. A choice, whose radio button is hidden, has it through `holds-key-focus` (`index.css`) and not `has-focus-visible`: WebKitGTK loses the second when the arrows move the focus.
- **Field borders** (`--input`) are 3:1 or more, so an empty field is easy to find. A field always has its own background, also on glass.
- **Placeholders** use the muted text colour, because the searches have no other label.
- **Disabled buttons whose text is still read** (*Hoy* while today is in view, *Cerrar* while a PDF is saved, those of an order being edited) have the muted background and text at full opacity (`READABLE_DISABLED` in `button.tsx`). The usual 50% falls below 4.5:1.
- **Busy buttons** (`aria-busy`) keep their full colour, because their text is the progress message.
- **What can only be read** (an order that changed while it was being edited) uses the muted text colour, never opacity. Its buttons are left out.
- **Switch:** 3.5 by 2rem, with a white knob. On is gold and off is grey, 3:1 or more, and its label always says which.
- **Star:** solid gold when chosen, and a thin outline in the muted text colour when not.
- **Messages:** dark on light and light on dark, opaque, with a 20px radius.
- **Popovers and menus** are opaque too: they open often, over text.

### Dialogs

- **Glass:** the popover colour at 88%, over what is behind it blurred by 22px. Where the web engine can't blur, it is opaque. Only dialogs and the cards of the entry screens have it.
- **A small title in the middle, a muted description of 14px below it, and the buttons one below the other,** as wide as the dialog, with the main one first. Tab follows what is seen. A description of several paragraphs or with a list is aligned to the left.
- **Errors are 16px** and in the danger colour, never like the description.
- A question is 26.25rem wide. A form is 36, and its buttons stay in view while it scrolls. In a short window they are side by side, so that more of the form is in view.

## The screens

- **Header:** on `bg-wash`, with a `soft-edge` line below. At the left the theme and who is working, whose icon is on a gold circle. In the middle *Pedidos*, at 1.75rem with 0.34em between letters, and the version. At the right *Reservas* and *Administrar*, in capitals of 0.8125rem with 0.14em between letters, each with its icon. Tab goes in that order.
  - *Reservas* looks chosen while its screen is open. The number of today's reservations still to come is on a gold circle, and isn't there when it is 0.
  - **The warnings** (no connection, and the backups) are next to who is working from 1536px, and on a row of their own below in a narrower window.
  - **Under 1024px** the title is 1.25rem, and the name of who is working is cut at 5rem.
- **Order bar** (`--bar*`): it is only in view while there is an order. It takes its space at once and slides inside it. The tiles are fitted once and glide to their new place, and so do the categories and the search.
  - **From 1280px it is a ticket at the side,** 20rem wide and as tall as the dishes: its title, the name, the service, how many products, the lines and *Registrar*. Each line is a row with a rule below, with its name first.
  - **In a narrower window it is a strip below the dishes.** Each line is a pill, with its buttons first. It shows two rows of them from 44rem wide and one in a narrower strip, and its height never changes with the order. *Registrar* is above, next to or below the lines, by the width that there is.
  - **The row above the lines** says how many products there are and how many lines are out of view, or, in the danger text colour, which dish keeps the order from being saved.
  - **The buttons of a line** are circles of 2.125rem, with 2.5 to tap. What a line says below its dish is 0.8125rem.
  - `--bar-line` is the background of a line, or of its buttons at the side, `--bar-button*` the buttons of a strip, and `--bar-off*` *Registrar* while there is nothing to register.
- **The line under the categories,** while there is no order, says how to begin and how to mark a dish sold out, in the muted text colour.
- **Pills of the categories:** soft, 2.5rem high, with a dot of the category's colour. The chosen one looks like any chosen option.
- **Dish tiles:** the `tile` utility draws a glow of the category's colour at the top right corner, a tint all over and some gold at the foot, in light and dark. The name is 1.5rem in a tile of 10rem or more and 1.25 in the rest, with a line height of 1.1, and the price one step below. Name, price and category have the text colour. Tiles are never shorter than 108px at 16px root (a two-line name, the price and the category); with more dishes the grid scrolls instead of shrinking the text.
  - **In the order:** a gold line of 2px, a shadow, and how many on a gold circle.
  - **Sold out:** a plain muted background, muted text, the name crossed out, and *Agotado* on a tag in the colour of a card. No colour of the category: it is told apart at once.
- **Pedidos de hoy:** its title is 1.375rem with 0.1em between letters, so that the count fits next to it in the narrowest column. *Terminados* is the same size, muted.
- **Queue cards:**
  - The row of actions has the next step (2.75rem high, as wide as it can be) and **⋯** next to it. *Editar* stays one row above, away from both.
  - Only *Registrar* is gold. The next-step buttons are soft, also the one of the *Siguiente* card.
  - *Siguiente* is a small caps tag in gold on the card's top edge, and that card has a gold border.
  - There is 0.75rem between cards, 1.5 between status groups and 2 above *Terminados*. In a search there are no groups.
  - While an order is being edited, the buttons of its card have the muted background and text at full opacity, so they can still be read.
  - Finished cards are smaller: no background, shadow or dishes, muted text, and the reason, or how long ago it was delivered, with **⋯** at the right of that line. There it has no border and doesn't make the card taller, but it is still 2.75rem to click. Its only entry is *Ver ticket*. A cancelled one has its name crossed out. In a search they are full size, with their dishes, except the ones undone at registration.
- **Administrar:** its navigation has an icon for each section, 1.5 thick, and one mark with the look of a chosen option that slides from one to the other.
  - **The title of a page** is on a band with `bg-wash`, 20px radius and 1.5rem inside, in the middle, with how much it holds below. Its main button is below the band, at the right.
  - The content is in the middle of the space: 48rem wide, 56 for *Talonarios* and 72 for *Productos* and *Ventas*. Its parts are cards with a heading of 1.375rem, or only the heading in *Ajustes*.
  - **Tables** have a 20px radius, small caps headings and a line between rows. Each product has the colour of its category next to its name. A row that is being dragged has the soft gold.
  - **An empty list** is a card with a dashed edge, a text of 1.25rem and what to do.
- **Entry screens** (*¿Quién está atendiendo?*, the first-time setup and the startup error): `bg-entry`, two soft lights of pink and gold on cream, with a glass card on top.
  - **The header stays in view, with its warnings.** The background begins below it. The question has no backdrop, and its card is never so tall that it reaches the header.
  - Each name is a button of 4.5rem with the role below. *Administrar* is smaller, in the middle.
  - *Pantalla oculta* and *Restaurando…* are only a text on the background of the app: they cover everything.
- **PIN pad** (`--pin-wrong`, `--pin-right`): a glass card with round keys. Its whole background changes after a PIN. The result is always written too. In short windows (the `short` variant in `index.css`) the pad drops its padlock and its keys go from 60 to 48px, so all of it stays in view.
- **Ticket paper** (`--paper`, `--paper-foreground`): the system monospace font (Consolas on Windows), 0.875rem, on an off-white receipt as wide as its lines: 48 characters for 80 mm paper and 32 for 58 mm. It's a preview of the printed talonario, not an app surface, so its two colours are the same in light and dark. It has only what a receipt printer can print: one ink, bold, and hyphens for the rules. *ANULADO* is a printed line, not a stamp.
- **Ticket dialog:** glass, with the paper on a muted background at the left, and its status, width and buttons at the right, or below it in a narrow window. Only the paper scrolls. While the file is written, its button says *Guardando PDF…* with a spinner. What happened is said below it, because messages are under the backdrop of a dialog.
  - **Buttons:** *Generar PDF* is the gold one, because it is the one that does something. *Imprimir* and *Cerrar* are soft.
  - ***Imprimir* is a simulation** until there is a printer. A drawn one (`--printer*`) appears above the paper, as wide as it, with a green light that blinks, and the paper comes out of its slot in steps. Like the paper, it has the same colours in light and dark. It is labelled *Impresora (simulación)*, and the text at the end says that no paper came out, with an information icon and in the muted text colour. It isn't a success and never looks like one.
- **Calendar** (*Talonarios* and *Reservas*): one month in a popover, 2.5rem per day, the week from Monday. The chosen day is gold, today has a gold border, and the days after the last one that can be chosen (today, or a year ahead in *Reservas*) are disabled, in the muted colour. There is 0.25rem between days, so that the chosen one and today don't merge; in short windows only between columns, so that six weeks fit. Its days are one stop for Tab: the arrows move by day and week, and PageUp and PageDown by month.
- **Talonarios:** *Emitido* has the colours of *Listo*, and *Anulado* its own. The total of a cancelled order is muted and crossed out, because nobody paid it. The check of the numbers is a line in the success text colour, or a box in the warning colours that says which are missing and what to do.
- **Ventas** *(2026-12-31, change `sales-metrics`)*: from top to bottom, the title with the days in view, the periods, the figures, the charts, the categories with the services and the cancelled orders, and the dishes. Under 1024px everything is in one column.
  - **Periods:** pills, like any choice. *Otras fechas* adds *Desde* and *Hasta* below, each with the calendar of *Talonarios*.
  - ***Exportar a Excel*** *(change `sales-export`)* is at the right of the periods, and below them, still at the right, where it doesn't fit. It is soft and not gold: the chosen period is gold already, and reading the sales is what the page is for. Its icon is a spreadsheet.
    - From when a place is chosen until the file is complete it says *Generando archivo…* with a spinner. It isn't disabled then, so it keeps the focus.
    - What happened is said below it, with an icon and in the success or the danger text colour, 22rem wide at most. It stays until the next export: a message that goes away by itself would be missed after a long one. The name of the file goes whole to its own line when it doesn't fit.
    - Without orders in view there is no button, but what happened with the last file stays.
  - **Figures:** the total is 1.875rem at 500, and the orders and the average 1.5 at 400, each under a small caps label. They are in Jost: numbers are never in Cormorant Garamond. What the amounts are is beside them, muted, always in view.
  - **Loading:** after 0.3 seconds of waiting for another period, *Cargando…* with a spinner goes next to the days and the figures fade to 50%. It is the only text that opacity makes lighter, and only until the answer comes. A quicker answer shows nothing.
  - **Anulados** takes the whole width when nothing was sold. With more than five rows of reasons, the services go below the categories, so that both columns end at a similar height. *Otros motivos* is last and muted.
  - **Ver pedidos** opens a dialog of 36rem. Only its list scrolls, with *Ver más* at its end, and *Cerrar* stays in view below a line.
  - **Asking for the PIN,** in the PIN-free mode: a card with the padlock of the PIN pad, why, and *Ver ventas* in gold. There is no figure behind it.
- **Charts:**
  - **Two forms.** Upright bars from zero for what goes in time (days, months, hours), and a table whose rows have a bar for what is compared (categories, services, reasons). No pies, and no library.
  - **One colour,** `gold-edge`, 3:1 or more on a card and on the muted track of a row. Nothing is told apart by colour, so there is no legend. A category has its dot next to its name.
  - **Upright bars** are 11rem tall at most and 1.5rem wide at most, with 6px corners on top and square at the foot, and 2px between them. Each has an equal part of the width, 9rem at most: a few bars go in the middle. The highest one has a thin line with its amount, which is the only axis.
  - **The chosen bar** has a muted background as tall as the chart, `primary` as its colour and its label in the text colour. A line of fixed height below the chart says what it has. It starts with the highest one, and nothing floats over the bars.
  - **Each bar is a button as tall as the chart,** so a low one is as easy to point at. They are one stop for Tab, and the arrows, Home and End move between them.
  - **Labels** are 0.75rem. Every hour has its own. Days and months have all of them up to 12, a day in two lines, and one in seven from there on.
  - **Bars of a row** are 0.5rem thick and fully round, below the name, on a muted track. The bar is a share of the total.
  - ***Ver como tabla*** changes the upright bars for a table with the same rows, 40rem wide at most.
- **Reservas, the day:** its title has no band, so that the buttons of the day fit next to it and the list has more height.
  - *Nueva reserva* is the only gold button.
  - *Almuerzo* and *Cena* are two headings, each with its hours next to it and its totals, muted, at the right. Below is a table like the one of *Talonarios*, or a card with one muted line when there is nothing.
  - A row has the time, and the customer with the phone number, who took it and the note below. Texts are never cut: they wrap and the row grows. Under 1024px wide, people and tables go below the customer. In the results of a search, the date of the calendar stands out, with the time and the shift muted below it, and which night it is for one after midnight.
  - The statuses use the colours that already mean the same: *Reservada* those of *Nuevo*, *Llegó* those of *Listo*, *No vino* those of *Entregado* and *Cancelada* those of *Anulado*. The rows of the last two have muted text.
  - ***Fuera de horario*** is a tag in the warning colours below the status. A day with its own hours says so above the groups, with a clock: it is information, not a warning.
- **Form of a reservation:** one column, except the day and the time, which are side by side.
  - What is read back to the customer (the date in full, the time and the shift) is 1.125 on the soft gold, right below them. It is the most visible thing in the form after its button.
  - The tables are chips with the name and the seats, 2.5rem high. A chosen one looks like any other choice of the app. Below them, one line says whether everyone fits, in the success or the warning text colour.
  - A table that was taken, or a shift without any, is a box in the warning colours above the chips. The errors that stop the form are at their field, in the danger text colour.
  - Its calendar opens at the side of the button, where it can use the whole height of a small window.
  - The time is a field with a clock at its right end, which opens the **list of times** in the same popover as the calendar. *Almuerzo* and *Cena* are side by side under small caps headings, with an hour and its half in each row, 4rem by 2.5 each. The chosen one is gold, like the chosen day. It is one stop for Tab: left and right move by half an hour, and up and down by an hour. In a narrow window it opens over the field, and what is read back stays in view.
- **Hours of lunch and dinner,** the same for one day and in *Ajustes*: a switch with the name of the shift, and below it two short fields, *Desde* and *Hasta*. While it is off, a muted line takes the place of the fields.

## Motion

- The mark of the chosen section of Administrar slides in 450 ms.
- Changing category: the new tiles replace the old ones at once, never leaving the grid blank, and settle in from half opacity (220 ms, 8 ms stagger). Pages in Administrar fade in only when you switch tabs; filters and toggles inside a page update it in place.
- Queue changes: an order slides in from the right when it's added (380 ms), with its full height from the start. The others slide to their new place (420 ms). An order that changes status gets a ring and a pop on its badge (≈ 900 ms). A removed order fades out (320 ms). While searching, cards don't slide.
- The order: slides in when it appears, from the right as a ticket and from below as a strip (420 ms). It goes away at once, because the tiles take its place, and it doesn't slide when someone comes back to the view.
- The menu makes room for the order: tiles, categories and the search glide from where they were, in the same 420 ms and with the same easing. Tiles also change size: only their background is stretched on the way, never their text. The same when the order goes away, and never when it is the window that changes.
- Messages: slide and fade in over 250 ms. The undo bar counts down 8 s after registering or emptying the bar, and 5 s after a status change, of an order or of a reservation. Each of the three has its own message, and they stack with the status change on top. A plain notice goes above them instead of replacing one. A newer status change replaces the one before.
- Dialogs: grow out of the button that opened them in 360 ms and shrink back into it in 240. Without a button, from 86% in the middle. It is in `ui/dialog.tsx`, so every dialog has it and no screen asks for it. The backdrop fades in over 200 ms and out over 240. When a dialog opens another one in its place, the first one goes away at once.
- Bars of a chart grow or shrink to their new height in 300 ms when the figures change.
- Popovers fade in over 200 ms and go away at once.
- The simulated printer: the ticket comes out in 22 steps over 2.2 s.
- Switches slide in 320 ms. Hover and press take 150 ms.
- Manager PIN: right PIN shows a check for about 0.7 s, then Administrar opens. Wrong PIN: the card shakes (420 ms) and stays red 1.2 s, then fades back (600 ms); it never blocks typing.
- Locate-it highlight: a new queue card, a saved reservation or a saved Administrar row glows once for 1.4 s, so the eye finds it.
- With reduce-motion on, all of it is off. Nothing waits for an animation (the PIN opens Administrar at once), and the undo countdown shows its seconds in the button instead of the bar.

## Relaxed rules

- **UX-04** (animations run 200–500 ms): hover and press feedback on tiles, pills and buttons runs 80–150 ms. `docs/design.md` §8 asks for motion that is "short, never blocking". At a busy counter a 200 ms hover feels slow. Animations that show a change stay at 200–500 ms. The longer ones are on purpose and never block: the 8 s and 5 s undo bars are countdowns, and the status ring (~0.9 s), the locate-it highlight (1.4 s) and the wrong-PIN red (1.2 s + 0.6 s fade) mark something the eye has to find. The simulated printer takes 2.2 s because a real one does, and the ticket can be closed meanwhile.
- **TYPO-08** (no weight below 400): only for headings, which are 300. They are 22px or more, and near-black on cream or the other way round.

The texts under 16px aren't a relaxed rule: that one can't be. They are the labels of 12, 13 and 14px in the table of sizes, which are the ones that the `app-shell` spec allows. Errors, fields and buttons are never among them, except the two buttons of the header.

## Where it lives in the app

- **Colours and shadows:** `src/styles/theme.css`. `:root` holds the light values and `.dark` the dark ones. shadcn's names are used where one fits (`--primary`, `--card`, `--muted-foreground`), and ours for the rest (`--warning-*`, `--success-*`, `--status-*`, `--category-*`).
- **Their names in Tailwind, the fonts, the sizes and the radii:** `src/styles/tokens.css`. The fonts come from `@fontsource-variable/jost` and `@fontsource-variable/cormorant-garamond`, so the app needs no internet.
- **Gradients, the glass and the layout of the order bar:** the utilities of `src/index.css`. Animations: `src/styles/motion.css`, and those that need to measure the page in `ui/useDialogZoom.ts` (dialogs), `lib/glide.ts` (the menu) and `orders/useSlide.ts` (the queue).
- **Controls:** `src/components/ui/`. Size, hover and focus are set there, not where they are used.
- **Switch:** `src/lib/theme.ts` and `src/components/ThemeToggle.tsx`.

**To add a colour:** give it a name that says what it is for, add its value to both `:root` and `.dark`, map it in `tokens.css`, and add its text/background pair to `src/theme.test.ts`. Components only use the names; `src/rawColors.test.ts` fails on a raw colour.

### Desktop behaviour

In place (`src/lib/desktopBehavior.ts` and `src/index.css`): no browser menu or text selection outside fields, and the browser's find, print, save, view-source, zoom and reload keys do nothing. Reload still works in development builds.

Later changes must keep:

- Dialogs and popovers take focus when they open, keep Tab inside, and give focus back to the button that opened them.
- Registrar shows a busy state (spinner, `aria-busy`) while the backend saves the order.
- Leave out the demo-only text: «Disponible en la versión completa» and the line under Ajustes.
