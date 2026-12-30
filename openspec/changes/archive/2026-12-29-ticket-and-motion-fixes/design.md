# Design

## Context

See proposal.md for the motivation. What shapes the approach, on 2026-12-29:

- **Every dialog goes through `DialogContent`** (`src/components/ui/dialog.tsx`): directly, or through `FormDialog`, `ConfirmDialog` and `PinPad`.
- **They never animate on closing.** Each one is mounted as `{asked && <Dialog open …/>}`, so React takes it out of the page at once. The `data-[state=closed]` classes only run when the same `Dialog` stays mounted with `open={false}`.
- **They open from 95% at their centre,** which is hardly seen. `docs/pending-checks.md` had it noted since `order-queue`.
- **The order bar takes its space at once** (`ui-redesign`, design §4). The categories wrap again in that commit. The tiles are fitted right after it, in a `ResizeObserver` with `flushSync`, before the browser paints.
- **`useSameSpot`** takes a second tap in the same place for one second, wherever the tiles are.
- **The PDF is made by `tickets/pdf.rs`** with `pdf-writer`. `POST …/ticket/pdf` gets a path of this laptop and writes the file there. The path comes from the system's save dialog, which only the desktop window has, so the button was hidden anywhere else (`isDesktopApp()`).

## Goals / Non-Goals

**Goals:**
- One place for the motion of the dialogs, that no screen has to know about.
- The page is always in its final state. What moves is only how it is seen.

**Non-Goals:**
- An animation library. `Element.animate` is enough, and it is what the app already uses.
- Animating popovers, or the order bar when it goes away.

## Decisions

### 1. Dialogs

`useDialogZoom` gives `DialogContent` and `DialogOverlay` a callback ref with a cleanup, which React calls when the element enters the page and right before it leaves.

- **Opening, 360 ms:** `animate()` from the rectangle of the control to none, with the opacity whole at 35% of the way. The values are those of the demo.
- **Closing, 240 ms:** an `inert` copy, without ids or role, takes the place of the dialog and shrinks into the control. The app already works without the dialog, so nothing waits. `fadeOut` in `useSlide.ts` does the same with a card.
- **The copy is made in a microtask, and only if the element did leave the page.** In development, `StrictMode` runs every cleanup once more right after mounting.
- **The copy keeps the scroll of what was scrolled,** which a clone loses.
- **When another dialog opens in the same update or while the copy is leaving,** the copy goes away and only its backdrop fades. Two dialogs crossing each other can't be read.
- **Where it comes from:** `lib/pressOrigin.ts` remembers the last control pressed, with the pointer or with Enter, Space or the menu key, for 1.5 s. A dialog can open after an answer of the backend, and an entry of a menu is gone by then, so its rectangle is kept. On closing, the control is measured again if it is still in the page.
- **Without a control,** from 86% in the middle.
- **The ticket opens once it is loaded.** It opened empty, and its size jumped when the paper arrived, halfway through the zoom. The backend is in the same laptop and answers in milliseconds. If it can't be loaded, the dialog opens to say so.
- **A lint rule** keeps `Dialog` and `AlertDialog` of `radix-ui` inside `ui/dialog.tsx`, so that the next dialog has this too.
- *Alternative:* `open={false}` and Radix's own exit animation. Every screen would have to keep the dialog mounted, and its data, until it ends.
- *Alternative:* View Transitions. They take the clicks of the whole page while they run.

### 2. The menu makes room

The layout of the view changes at once, as before, and each piece is animated from its old rectangle to its new one, in the 420 ms and the easing of the bar. The line that says how to begin fades in, because the categories pass over it.

- **`Glide`** wraps the column of the menu and is a class: `getSnapshotBeforeUpdate` is the only place where React lets the page be measured before it changes. It compares `when`, which is whether the bar is in view, so a resize or a new dish moves nothing.
- **It measures what is seen,** also halfway through another glide, so adding and removing a dish quickly doesn't jump.
- **`data-glides`** says how each piece moves. A tile, a category and the search only `move`. The background of a tile is an element of its own, without text, and it can `resize`: it is stretched on the way. The price moves with the foot of its tile. A piece inside another one only makes up the difference between both.
- **Only what is in view glides,** before or after. With 40 dishes most of them aren't.
- *Alternative:* scale the whole tile. In the first frame the names jumped to another size, and they were stretched until the end.
- *Alternative:* give each tile its real width and height in every frame. It looked the best, but at 1920×1080 with 40 dishes it took 47 ms a frame.
- **The tiles are fitted in the same update.** `TileGrid` measures its space again when the bar changes, in a layout effect, and `Glide` plays in a microtask after it. Without it, the glide would aim at tiles that aren't fitted yet.
- **While all the tiles fit, their list doesn't clip them.** The ones that were where the bar is now leave from under it. When the dishes scroll, they are clipped as before.
- **A tap** goes to the tile that is seen, because the browser hits what is drawn. The same place is still taken by `useSameSpot`.
- *Alternative:* animate the width of the column. The tiles would be fitted on every frame and change columns halfway, which `ui-redesign` already ruled out.

### 3. The PDF outside the desktop window

`POST /api/orders/{id}/ticket/pdf/download` answers with the file itself, `application/pdf`. It is a POST because it is recorded in the history, like the other one, and needs a current user.

- **The same `pdf::render`,** so both files are identical.
- **The button is always there,** and `useSavePdf` decides how the file is delivered: the system's save dialog in the desktop window, a download anywhere else.
- **The route with a path stays for the desktop app.** It asks before replacing a file, adds `.pdf` and leaves no half-written file. For another computer it would write on the disk of the server, so that one has to use the download (docs/design.md §9).
- *Alternative:* always download, also in the desktop window. The file would go to the downloads folder without asking, which the spec doesn't want, and each webview does it in its own way.

### 4. The simulated printer

- **`usePrintSimulation`** has three states: nothing, printing and done. **`PrinterScene`** draws the printer above the paper, and the paper comes out in 22 steps over 2.2 s, like a thermal printer. The demo's values.
- **It says what it is twice:** *Impresora (simulación)* on the printer from the start, and at the end that no paper came out. Someone who only sees the animation must not wait for a ticket.
- **No *COPIA*.** It marks a second print, and nothing was printed.
- ***Generar PDF* stays the gold button,** because it is the one that does something. `ticket-printing` can change that.
- **The dialog can be closed meanwhile:** nothing would be lost.
- **It is only in the UI.** `ticket-printing` replaces these two files and the text.

## Risks / Trade-offs

- **The blur of the glass while a dialog grows from a small button** costs more than from 95% → Measured below. The blur doesn't have to wait for the end of the zoom.
- **A name takes its new lines at once,** before its tile has its new width → Its size and its place don't jump, and most of the glide is over in the first 150 ms.
- **The round corners of a tile are stretched for a moment** → By less than a half, and only the background. It isn't seen at that speed.
- **Someone believes that the ticket was printed** → The two texts of §4. The restaurant has no printer yet.
- **Windows can't be tried here** → docs/pending-checks.md.

## Measured

On 2026-12-29, with the production build in a real window of WebKitGTK 2.54 on this laptop (Intel UHD 630). Milliseconds between two frames; 16 is as smooth as the screen can be.

| | Median | 95% under | Over 34 ms |
|---|---|---|---|
| Menu of 12 dishes, 1366×768 | 17 | 26 | 1 of 248 |
| Menu of 40 dishes, 1366×768 | 17 | 30 | 2 of 239 |
| The same without the glide, only the bar | 17 | 31 | 3 of 241 |
| Menu of 12 dishes, 1920×1080 | 18 | 27 | 2 of 230 |
| Menu of 40 dishes, 1920×1080 | 26 | 47 | 35 of 156 |
| A dialog that opens, 1366×768 | 16 | 21 | 1 of 229, its first frame |
| A dialog that closes, 1366×768 | 16 | 39 | 8 of 140, at its end |

- **At the size of the restaurant's laptop the glide costs nothing** that can be measured.
- **40 dishes in one category at 1920×1080** go at about 40 frames a second. A category that long on a screen that large is unlikely.
- **The last frame of a dialog that closes** is late, about 40 ms, when the copy and its blur leave the page. Two more runs noted where the late frames were: the seven of them were there, also with the animation twice as long.
