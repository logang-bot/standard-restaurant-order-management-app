# Sabores de Casa demo: how to show it

A clickable demo of the order system, for showing to the client and recording on video. It's a mock: there's no server and no real data, and nothing is saved. Reloading the page starts it fresh.

This guide covers **setting it up on Windows, every feature and how to show it, and how to record it**.

For the narrated video, use [`SCRIPT.md`](SCRIPT.md): shot by shot, with the Spanish narration to read. This guide is the complete reference, and it includes extras that aren't in the video.

The click instructions are in English. Everything on screen is in Spanish.

---

## 1. Set up on Windows

### Get the files

- **If the repository is on the Windows machine:** use `docs\demo\` as it is.
- **If not:** copy the whole `docs/demo` folder, for example to `C:\Users\<you>\Desktop\demo\`. A zip on a USB stick or in the cloud works. The folder is about 400 KB and self-contained: fonts and icons are inside, nothing loads from the internet, and it works offline.
- Keep the folder's structure as it is: `index.html` needs the `css`, `js` and `fonts` folders next to it.

### Open it

1. Use **Microsoft Edge** or **Google Chrome**. Firefox works too.
2. Double-click `index.html`. If it opens in another program, right-click → **Open with** → Edge or Chrome.
   Or drag `index.html` onto an open browser window.
3. The address looks like `file:///C:/Users/<you>/Desktop/demo/index.html`.

### Choose the style

There are two candidate styles. The client will pick one.

| Style | How |
|---|---|
| **Nítido** (white and teal), the default | open `index.html` as it is |
| **Cálido** (cream and paprika, dark order bar) | add `#style=warm` to the end of the address, press Enter, then **F5** |

Or press **Alt+Shift+T** at any time to switch between the two without reloading. The address updates, so F5 keeps the style.

To see all three styles side by side (including Nocturno, the rejected one), open `style-options\index.html`.

### Prepare the screen

- **Display scaling:** the demo is designed for 1920×1080 and 1366×768, and it also fits the common Windows scalings (125%, 150%). For the sharpest recording on a 1920×1080 screen, set **Settings → System → Display → Scale** to **100%**.
- **Browser zoom:** **Ctrl+0** (100%).
- **Full screen:** **F11** (press it again to leave).
- **Notifications:** turn on **Do not disturb** (Settings → System → Notifications), so nothing pops up during a recording.
- **Animations:** keep **Settings → Accessibility → Visual effects → Animation effects** **On**. When it's off, the demo turns off its animations too: everything still works, but the video loses its motion.
- **Mouse:** any mouse works. Right-click is used for "Agotado" (see 3.6).

---

## 2. Controls

| Key or action | What it does |
|---|---|
| **Alt+Shift+R** | Reset the demo: fresh orders and times, empty order, Ana at the counter. It keeps the current style and doesn't reload. |
| **Alt+Shift+T** | Switch style: Nítido ↔ Cálido. |
| **F5** | Reload. Also a full reset, since nothing is saved. |
| **F11** | Full screen on/off. |
| Typing a letter (with no text box selected) | Search the menu ("type-to-find"). **Esc** clears the search. |
| **Enter** in the customer name box | Register the order. |
| **Esc** with a window open | Close the window. |
| **Manager PIN** | **1234**, typed on the screen keypad or with the keyboard digits. |

**About the shortcuts on Windows**
- If your PC has two keyboard languages installed, **Alt+Shift** is also Windows' language switch. If a shortcut doesn't respond or the keyboard language changes, use **F5** to reset, and the address (`#style=…`) to change style. Check that the keyboard language is still the right one before typing names.
- The demo's times are relative to when it was last reset. Reset just before you start showing it, so "hace 3 min" stays true and the duplicate warning (3.3) works. It only works for about 12 minutes after a reset.

---

## 3. Every feature, step by step

Start each section from a fresh demo (**Alt+Shift+R**) unless it says otherwise. The demo starts with:

| | |
|---|---|
| Restaurant | Sabores de Casa |
| Staff | **Ana Quispe** (Recepción, signed in) and **Marcelo Choque** (Encargado, PIN 1234) |
| Menu | 35 dishes in 6 categories. **Chairo** (Sopas) is sold out. |
| Queue | #1–#8. **#3 Valeria** Listo; **#4 Don Hugo** and **#5 Mariela** Preparando; **#6 Luis**, **#7 Doña Elena** and **#8 Carla** Nuevo; **#1 Rosa** Entregado and **#2 Jorge** Anulado, both under "Terminados" |
| Next order number | #9 |

### 3.1 The order screen at a glance

- **Header:**
  - the restaurant name and "Pedido nuevo"
  - the working date. Before 04:00 it still shows the previous day: the working day starts at 04:00, as in the real app.
  - **Administrar**
  - the signed-in person, which you can change (see 3.10)
- **Left:**
  - the menu tiles. They open on **Populares**, the 10 most ordered dishes.
  - the category pills, each with its colour
  - the search box
- **Bottom:** the order bar, with Cliente · Pedido · Registrar.
- **Right:** "Pedidos de hoy", the queue.

The tiles resize to fill the space. A category with few dishes (Sopas) gets big tiles, and one with many (Bebidas) gets smaller ones.

### 3.2 Take an order

1. Tap **Salteña de carne** twice. The tile shows a badge **2**, and the bar shows "2× Salteña de carne".
2. Tap the **Platos** pill, then **Silpancho**.
3. Without clicking any text box, type **lim**. Only Limonada stays. Tap it, then press **Esc** to clear the search.
   - Typing something with no match, for example **xyz**, shows «Ningún producto coincide con «xyz»» and a button **Usar «xyz» como nombre del cliente**, for when a name was typed before clicking Cliente.
   - The search ignores accents: **salteña** and **saltena** both work.
4. On an order line:
   - **+** and **−** change the quantity. **−** at 1 removes the line.
   - The **pencil** opens the note: tap a suggestion (sin cebolla, sin llajua, poco picante, para llevar, sin hielo) or type your own, then **Guardar**.
   - Open it again to edit the note, or to remove it with **Quitar nota**.
   - The note shows under the dish on the line.
5. **Missing name:** with the name box empty, tap **Registrar**. The box shakes and says «Falta el nombre».
6. Type **Fernando** in **Nombre del cliente**. The button shows the total: **Registrar · Bs 59,00**.
7. Tap **Registrar**, or press **Enter** in the name box.

**You'll see:**
- The order **#9 Fernando** slides into the queue, highlighted, and the list scrolls to it.
- A toast: «Pedido #9 de Fernando registrado», with **Deshacer pedido** and an 8-second bar.
- Above it, a separate small notice: «Imprimiendo ticket N° 9…» changes to «Ticket N° 9 impreso». The ticket prints automatically on every order.
- The order bar empties, ready for the next customer.

### 3.3 Duplicate warning

**By name:**
1. Tap any dish.
2. Type **carla** in the name box. Lowercase is fine.
3. Tap **Registrar**. A window appears: «¿Es un pedido repetido?». It says Marcelo registered an order for Carla (#8) 3 minutes ago.
4. Choose one:
   - **Ver pedido existente** closes the window, scrolls to #8 and flashes it. Your order stays in the bar.
   - **Registrar de todos modos** registers it anyway.

**By identical items:**
1. Tap **Salteña de pollo** twice and **Mocochinchi** once. That's exactly what #8 has.
2. Type any name, for example **Pedro**, and tap **Registrar**.
3. The window says «El pedido #8 tiene exactamente los mismos productos…».

The warning covers orders from the last 15 minutes and ignores cancelled ones.

### 3.4 Undo an order

1. Register an order (3.2).
2. Within 8 seconds, tap **Deshacer pedido** on the toast.

**You'll see:**
- «Pedido #9 deshecho. Bote el ticket impreso.» (the printed ticket must be thrown away)
- The order goes back into the bar, with the name, ready to fix.
- **#9 isn't erased.** It moves to Terminados as **Anulado** with the reason «Deshecho al registrar», so the talonario numbers never have gaps.
- Registering again gives **#10**.

### 3.5 Move orders along the queue

The queue groups active orders. With the default setting (see 3.13), the order is **Listo → Nuevo → Preparando**, oldest first within each group. **SIGUIENTE** marks the oldest Nuevo order: the next one to start.

1. On **#6 Luis** (SIGUIENTE), tap **Empezar a preparar**. Luis moves into the Preparando group, and SIGUIENTE moves to #7.
2. On **#4 Don Hugo**, tap **Marcar listo**. He moves up to the top, with the Listo orders.
3. On **#3 Valeria**, tap **Marcar entregado**. She moves down to **Terminados**.

Each move shows a toast such as «Pedido #6: Preparando» with **Deshacer** for 5 seconds, in case of a mis-tap. A double-click moves only one order.

**Animations to point out:**
- A card that changes status shows a coloured ring, and its badge pops.
- The other cards slide to their new places.
- New orders slide in, and finished ones fade out of the active list.
- "N en curso" next to the title counts the active orders.
- The "hace N min" times update by themselves every 30 seconds.

### 3.6 Sold out ("Agotado")

1. **Right-click** a tile, for example **Pique macho**. On a touch screen, press and hold for half a second.
2. Confirm with **Marcar agotado**.
   - The tile turns grey and struck through, with the tag **Agotado**.
   - If it was in the current order, it's removed from it.
3. Tap the grey tile: it shakes and can't be added.
4. To undo it, right-click it again and choose **Sí, disponible**.

The demo starts with **Chairo** (Sopas) sold out. In the real app, sold-out marks clear automatically the next day.

### 3.7 Cancel an order

1. On an active order, for example **#7 Doña Elena**, tap **⋯** → **Anular pedido**.
2. Tap **Anular pedido** without a reason. It asks: «Elija o escriba un motivo».
3. Pick a reason (El cliente se fue, Pedido repetido, Error al registrar, Cambió de pedido), or type one in **Otro motivo…**.
4. Tap **Anular pedido**. The order moves to Terminados as **Anulado**, with its reason.

### 3.8 Ticket, printing and PDF

1. On any order, for example #8 Carla, tap **⋯** → **Ver ticket**. You see the ticket exactly as the 80 mm receipt printer will print it:
   - the header and address
   - **Talonario N° 8** with the working date and time
   - customer, dishes with notes, total
   - «Atendido por», and the footer
2. Tap **Imprimir copia**. It says "copia" because every ticket already printed when its order was registered. The printer animation plays for about 2 seconds, the reprint is marked **\*\*\* COPIA \*\*\***, and «Ticket N° 8 impreso» appears.
3. Tap **Generar PDF**. After a moment: «PDF guardado: talonario-DD-MM-N8.pdf». This is a mock: no file is created.
4. **A cancelled order's ticket:** on #2 Jorge (Terminados), tap **⋯** → **Ver ticket**. It's stamped **ANULADO**, with the reason.
5. **Cerrar** or **Esc** closes the window.

### 3.9 Search today's orders

Type in **Buscar por nombre o número** above the queue:
- **3** or **#3** finds order #3 by its number.
- **elena** finds "Doña Elena". It ignores accents and capitals, and partial names work.
- The search includes finished and cancelled orders.
- Clear the box to see the full queue again.

### 3.10 Change who's working

1. Tap the name at the top right ("Ana · Recepción").
2. Choose **Marcelo Choque**.

The orders you register from then on say «por Marcelo». Reset (Alt+Shift+R) brings back Ana.

### 3.11 Administrar: PIN and dishes (Productos)

1. Tap **Administrar**. The PIN pad appears.
   - Try a wrong PIN, for example **1 2 3 5**: the PIN card shakes, turns red for a moment and says «PIN incorrecto».
   - Enter **1234** with the keypad or the keyboard. **Borrar** (⌫) deletes a digit.
   - With the right PIN the card turns green, the keypad slides away, a check draws itself in the middle with «PIN correcto», and Administrar opens a moment later.
2. **Productos** shows every dish:
   - its colour dot and description
   - its category and price
   - a **★** for Populares
   - a switch for **Disponible / Agotado**
   - **Editar**
3. Use the category pills above the list to filter it (Todos, Salteñas, Platos…). The list updates in place.
4. Tap the **★** on a dish to add it to or remove it from Populares.
5. Use the **Disponible** switch: Pique macho, if you marked it in 3.6, shows **Agotado**.
6. **Edit a dish:** tap **Editar** on **Salteña de carne**.
   - Change the price to **8,50** and tap **Guardar cambios**. The row flashes.
   - The price accepts `8,50`, `8.50` and `1.234,50`.
7. **New dish:** tap **Nuevo producto**.
   - Tap **Agregar al menú** while the form is empty, to show the checks under each field: «Escriba el nombre del producto.» and the price check.
   - Fill in:
     - Nombre: **Salteña de queso**
     - Categoría: **Salteñas**
     - Precio: **9,50**
     - Descripción: **Masa horneada rellena de queso y cebolla.**
     - Nombre corto (optional): the name used on the kitchen screen and the ticket
   - Turn on **Mostrar en Populares**. **Disponible hoy** is already on.
   - Tap **Agregar al menú**.
8. **Hide a dish:** **Editar** on any dish → turn off **Visible en el menú** → **Guardar cambios**. It gets the tag **Oculto** and disappears from the order screen. Turning the switch back on brings it back.

### 3.12 Administrar: categories and talonarios

1. **Categorías:** each category has its colour, its number of dishes, and a preview of its pill as it appears on the order screen.
   - **Nueva categoría:** type **Desayunos**, pick a colour (the preview updates live), then **Crear categoría**.
   - A name that already exists, for example **Sopas**, shows «Ya existe una categoría con ese nombre.».
   - **Editar** on an existing category lets you rename it or change its colour. The order screen uses the new colour.
2. **Talonarios:**
   - every number issued today, with time, customer, status (emitido / anulado) and total
   - the summary for the working day: issued and cancelled
   - «Sin saltos en la numeración», confirming there are no gaps
3. **Empleados** and **Copias de seguridad** only show "Disponible en la versión completa". They aren't built in the demo.

### 3.13 Administrar: settings (Ajustes)

**Orden de los pedidos** decides how "Pedidos de hoy" is grouped:
- **Listos primero** (the default): Listo → Nuevo → Preparando. Orders ready to hand over are always at the top.
- **Nuevos primero:** Nuevo → Preparando → Listo.

Choose **Nuevos primero**, then **Volver a pedidos**: the cards slide into the new order. Reset brings back Listos primero.

### 3.14 Back to the order screen

**Volver a pedidos**, in the header. Your changes are already there:
- the new **Desayunos** pill. Tap it: «Esta categoría todavía no tiene productos.»
- **Salteña de queso** in Populares
- Salteña de carne at **Bs 8,50**
- dishes hidden in 3.11 are gone from the menu

---

## 4. Recording on Windows

Record **twice, once per style** (Nítido, then Cálido), following [`SCRIPT.md`](SCRIPT.md). Each take is about 7–8 minutes.

### Recording tools (all free)

| Tool | How | Notes |
|---|---|---|
| **Snipping Tool** (Windows 11) | **Win+Shift+R**, select the whole screen, **Start**. Turn on the microphone in its toolbar. | The simplest. Saves an MP4. |
| **Xbox Game Bar** | **Win+Alt+R** starts and stops recording the browser window. **Win+Alt+M** turns the microphone on or off. | Records one app window. Saves to `Videos\Captures`. |
| **OBS Studio** (obsproject.com) | Add a **Display Capture** source and your microphone, then **Start Recording**. | The most control: quality, audio levels, a countdown. |

To edit afterwards (cutting mistakes, adding a title), **Clipchamp** comes with Windows 11.

### A good recording session

1. Close other programs, and turn on Do not disturb.
2. Open the demo, choose the style, and press **F11**.
3. Do a dry run of the script once, without recording.
4. Press **Alt+Shift+R** right before you start recording.
5. Start recording. Wait 2 seconds, then begin shot 1.
6. Move the mouse calmly, and pause a moment after each click so viewers can follow.
7. If you make a mistake, keep going: pause, press Alt+Shift+R, and redo that shot from the start. Cut the mistake out later.
8. Stop recording, switch style (**Alt+Shift+T**), reset, and record the second take.

---

## 5. Troubleshooting

| Problem | Fix |
|---|---|
| The page is unstyled, or the icons are missing | The folder lost its structure. Copy the whole `demo` folder again, with `css`, `js` and `fonts` next to `index.html`. |
| `#style=warm` doesn't change anything | Press **F5** after changing the address, or use **Alt+Shift+T**. |
| Alt+Shift+R / Alt+Shift+T do nothing, or switch the keyboard language | Click on an empty area of the page first. If it still doesn't work, use **F5** to reset and the address to change style. |
| No animations | Windows "Animation effects" is off: Settings → Accessibility → Visual effects. |
| The duplicate warning doesn't appear for Carla | More than about 12 minutes have passed since the last reset. Press Alt+Shift+R. |
| Typing a dish name doesn't search | A text box has the focus. Click on an empty area of the menu first. |
| Something looks broken | Press F5. If it persists, open `index.html#debug`: an error counter appears in the corner. Send a screenshot. |

---

## 6. Checking that everything works (optional, not for recording)

Open `index.html#selftest`. In a few seconds, the demo clicks through the whole script by itself and shows a panel: **SELFTEST PASSED — 101/101 ok**. Use `index.html#selftest=live` to watch it run at human speed, with animations. Press F5 without `#selftest` before showing or recording.
