# Demo video script

Two recordings of the same script, one per candidate theme: **Nítido** first, then **Cálido**. The client then picks one (see `DESIGN.md`).

- **Do:** the click instructions, in English. They're only for you.
- **Decir:** the narration, in Spanish, ready to read aloud.
- **Se ve:** what should be on screen when the shot ends, so you can tell it went right.

The full script takes about 7–8 minutes per theme.

To set up on Windows, see the full list of features (including extras not in the video) and find recording tools, read [`README.md`](README.md).

## Before you record

1. Open the demo by double-clicking `docs/demo/index.html`. It works offline, with no server.
   - Nítido: `index.html` (the default) or `index.html#style=crisp`.
   - Cálido: `index.html#style=warm`.
   - `?style=warm` works too in Firefox and Chrome. Use `#style=` if a browser drops it.
   - Or press **Alt+Shift+T** at any time to switch between the two styles without reloading. The address updates too, so F5 keeps the style. Do it before you start recording, not during: it shows a short «Estilo: …» notice.
2. Press **F11** for full screen. Set the browser zoom to 100% (Ctrl+0). Close other tabs and silence notifications.
3. Record at 1920×1080 if you can. 1366×768 also works; everything scales.
4. Press **Alt+Shift+R** just before you start. It resets the demo without reloading:
   - fresh queue, empty order, Ana at the counter
   - times start again from now, so "hace 3 min" stays true
   - The duplicate warning in shot 3 only fires for about 12 minutes after a reset. Reset again if you stop for a while.
5. Manager PIN: **1234**.
6. If you make a mistake mid-shot, press Alt+Shift+R and start that shot again from the top of the script. Every shot assumes the shots before it were done.

Don't record with `?debug` or `?selftest` in the address. Those are for checking only (see the end of this file).

---

## Shot 1 — First look (≈ 30 s)

**Do:**
1. Don't click anything. Slowly move the mouse over the three areas:
   - the menu tiles
   - the order bar at the bottom
   - the queue on the right

**Decir:**
> Esta es la pantalla principal del sistema de pedidos de Sabores de Casa. A la izquierda está el menú, con los platos más pedidos primero. Abajo se arma el pedido del cliente, y a la derecha están los pedidos de hoy: arriba los que ya están listos para entregar, y después los demás, en orden de llegada.

**Se ve:** "Pedido nuevo", the Populares tab, the empty order bar, and 6 orders in progress in the queue. **#3 Valeria (Listo)** is at the top, and **SIGUIENTE** marks #6 Luis, the oldest new order.

## Shot 2 — Register an order (≈ 60 s)

**Do:**
1. Tap **Salteña de carne** twice. The tile shows a badge "2".
2. Tap the **Platos** pill. The tiles change with a short animation. Tap **Silpancho**.
3. Type **lim** on the keyboard, without clicking anywhere first. Only Limonada stays. Tap it, then press **Esc** to clear the search.
4. In the order bar, tap the pencil on **1× Silpancho**, tap the suggestion **sin cebolla**, then **Guardar**.
5. Show the **−** and **+** on a line: tap + then − on Limonada.
6. Click **Nombre del cliente** and type **Fernando**.
7. Tap **Registrar · Bs 59,00**.

**Decir:**
> Para tomar un pedido, toco los platos. Si el cliente quiere dos, toco dos veces. Si no está en Populares, cambio de categoría… o simplemente escribo: "lim", y aparece la limonada. Cada plato puede llevar una nota, por ejemplo "sin cebolla". Pongo el nombre del cliente, y el botón ya me muestra el total. Registro… y el pedido aparece en la cola, marcado para que no se pierda de vista. El ticket se imprime solo, en ese mismo momento; no hay que esperar ni tocar nada más.

**Se ve:**
- A toast "Pedido #9 de Fernando registrado" with **Deshacer pedido** and an 8-second bar.
- Above it, a separate small notice "Imprimiendo ticket N° 9…". After about 2 s it turns into "Ticket N° 9 impreso" and goes away on its own.
- #9 slides into the queue, highlighted.

## Shot 3 — Undo (≈ 30 s)

**Do:**
1. Before the 8 seconds run out, tap **Deshacer pedido** on the toast.
2. Point at the order bar: the draft is back, with Fernando's name.
3. Tap **Registrar · Bs 59,00** again.

**Decir:**
> ¿Me equivoqué? Durante ocho segundos puedo deshacer el pedido. El ticket ya salió, así que el sistema me recuerda botarlo, y el pedido vuelve a la barra para corregirlo. El número 9 no se borra: queda como anulado, así los talonarios nunca tienen saltos. Lo registro de nuevo, y ahora es el número 10.

**Se ve:**
- The toast says «Pedido #9 deshecho. Bote el ticket impreso.»
- #9 moves to Terminados as **Anulado**.
- The new order is **#10 Fernando**.

## Shot 4 — Duplicate warning (≈ 40 s)

**Do:**
1. On the Populares tab, tap **Salteña de pollo**.
2. Type **carla** in Nombre del cliente, in lowercase on purpose.
3. Tap **Registrar**. A dialog appears: «¿Es un pedido repetido?».
4. Pause on it, then tap **Ver pedido existente**.
5. Optional: if you want to show the other button instead, tap **Registrar de todos modos**. That registers #11, and later shots still work.
6. Clear the bar: tap **−** on 1× Salteña de pollo and delete the name.

**Decir:**
> Si alguien intenta registrar un pedido con el mismo nombre, o con los mismos platos, de hace pocos minutos, el sistema avisa. Aquí me dice que Marcelo ya registró un pedido para Carla hace tres minutos. Puedo ver el pedido existente, o registrarlo de todos modos si de verdad es otro.

**Se ve:**
- The dialog names #8, Marcelo and "hace 3 min".
- "Ver pedido existente" scrolls to #8 Carla and flashes it.
- The bar is empty again.

## Shot 5 — Moving orders along the queue (≈ 50 s)

**Do:**
1. On the card tagged **SIGUIENTE** (#6 Luis), tap **Empezar a preparar**. Luis slides down into the Preparando group, and SIGUIENTE moves to #7.
2. On **#4 Don Hugo**, tap **Marcar listo**. Don Hugo moves up to the top, next to Valeria, because ready orders come first.
3. On **#3 Valeria**, at the top, tap **Marcar entregado**.
4. Each time, pause so the change is visible:
   - the card's ring and badge animate
   - the cards slide to their new place
   - a delivered order fades into Terminados
   - a toast says what changed, with **Deshacer**

**Decir:**
> Cada pedido tiene un solo botón grande con el siguiente paso: empezar a preparar, marcar listo, marcar entregado. Un toque y listo, y si me equivoco, lo deshago desde el aviso. Cuando un pedido está listo, sube arriba de todo, para que nadie se olvide de entregarlo. La etiqueta "Siguiente" muestra cuál toca preparar, y los pedidos entregados pasan abajo, a Terminados.

**Se ve:** #4 Don Hugo (Listo) at the top, #6 Preparando, #3 under Terminados as Entregado.

## Shot 6 — Cancel an order (≈ 40 s)

**Do:**
1. On **#7 Doña Elena**, tap **⋯** and then **Anular pedido**.
2. Tap **Anular pedido** in the dialog without choosing a reason. It asks for one: «Elija o escriba un motivo».
3. Tap the reason **El cliente se fue**, then **Anular pedido**.

**Decir:**
> Para anular un pedido, uso los tres puntos. El sistema siempre pide un motivo; no deja anular sin explicar por qué. El número queda registrado como anulado, con su motivo.

**Se ve:** #7 fades out of the active list and appears under Terminados as **Anulado**.

## Shot 7 — Ticket, printing and PDF (≈ 60 s)

**Do:**
1. On **#10 Fernando**, tap **⋯** and then **Ver ticket**.
2. Point at the ticket. It has:
   - the restaurant header
   - **Talonario N° 10** with the date
   - the lines, with "sin cebolla"
   - the total
   - "Atendido por"
3. The button says **Imprimir copia**, because the ticket already printed when the order was registered. Tap it and wait about 2 seconds while the ticket comes out of the printer. The reprint is marked **\*\*\* COPIA \*\*\***, and «Ticket N° 10 impreso» appears.
4. Tap **Generar PDF**. Wait for the toast «PDF guardado: talonario-…-N10.pdf».
5. Tap **Cerrar**.
6. Optional: scroll the queue to Terminados and open **⋯ → Ver ticket** on **#7 Doña Elena**. The ticket is stamped **ANULADO** with its reason.

**Decir:**
> Cada pedido tiene su ticket, con el número de talonario del día. El original se imprimió al registrar el pedido. Si hace falta otro, desde aquí se imprime una copia… y sale marcada como copia, para que nunca haya dos originales. También se puede guardar en PDF. Y si un pedido fue anulado, su ticket lo dice claramente.

**Se ve:** the printer animation, COPIA on the reprint, the "impreso" status, and the PDF toast.

> Note: the printer and the PDF are mocks in this demo. The real printing is a later feature.

## Shot 8 — Sold out (≈ 30 s)

**Do:**
1. Click the **Populares** pill.
2. **Right-click** **Pique macho**. On a touch screen, press and hold instead.
3. In the dialog, tap **Marcar agotado**.
4. Tap the greyed-out tile to show it can't be added.
5. Optional: right-click it again to make it available.

**Decir:**
> Si se acaba un plato, lo marco como agotado con clic derecho, o manteniendo presionado en pantalla táctil. Queda en gris y nadie lo puede agregar por error. Al día siguiente vuelve a estar disponible.

**Se ve:** Pique macho greyed out with the tag **Agotado**, and a toast.

## Shot 9 — Search today's orders (≈ 25 s)

**Do:**
1. Click **Buscar por nombre o número** above the queue. Type **10**: only #10 Fernando stays.
2. Clear it and type **elena**: #7 Doña Elena is found, even without the accent or capital letter.
3. Clear the search box.

**Decir:**
> Cuando un cliente pregunta por su pedido, lo busco por número o por nombre. No importan las tildes ni las mayúsculas.

**Se ve:** the queue filters as you type.

## Shot 10 — Manage: PIN, dishes and prices (≈ 70 s)

**Do:**
1. Tap **Administrar** in the header. The PIN pad appears.
2. Tap **1**, **2**, **3**, **5** first: the PIN card shakes and turns red for a moment. Then tap **1 2 3 4**: the card turns green, the keypad slides away, a check draws itself with «PIN correcto», and Administrar opens a moment later.
3. On the **Productos** list, point at:
   - the description under each name
   - the ★ Popular column
   - the **Disponible / Agotado** switch (Pique macho shows Agotado)
4. Tap **Editar** on **Salteña de carne**. Change the price to **8,50** and tap **Guardar cambios**.
5. Tap **Nuevo producto** and fill in:
   - Nombre: **Salteña de queso**
   - Categoría: **Salteñas**
   - Precio: **9,50**
   - Descripción: **Masa horneada rellena de queso y cebolla.**
   - Turn on **Mostrar en Populares**
6. Tap **Agregar al menú**.

**Decir:**
> La parte de administración está protegida con el PIN del encargado. Aquí se maneja el menú: cada producto tiene su precio, su descripción, si aparece en Populares y si está disponible hoy. Cambiar un precio es así de simple. Y para agregar un producto nuevo, le pongo nombre, categoría, precio y una descripción.

**Se ve:**
- Wrong PIN: the card shakes, turns red and says «PIN incorrecto». Right PIN: the card turns green and a check draws itself with «PIN correcto · Abriendo Administrar…».
- Every dialog (the PIN, Nuevo producto…) grows out of the button that opened it and shrinks back into it when it closes.
- The row flashes after each save.
- The toast «"Salteña de queso" agregado al menú» appears.
- The list shows 36 dishes.

## Shot 11 — Manage: categories, talonarios and settings (≈ 70 s)

**Do:**
1. Tap **Categorías** in the side menu.
2. Tap **Nueva categoría**. Type **Desayunos**, pick the **green** swatch, and point at the preview pill.
3. Tap **Crear categoría**.
4. Tap **Talonarios**. Point at the issued and cancelled numbers and at «Sin saltos en la numeración».
5. Tap **Ajustes**. Point at **Orden de los pedidos** and its two options. **Listos primero** is selected.
6. Tap **Nuevos primero**.
7. Tap **Volver a pedidos** and watch the queue: the cards slide into the new order, with the new orders on top.
8. Point at the new **Desayunos** pill. Tap it to show "Esta categoría todavía no tiene productos."
9. Tap **Populares** to show **Salteña de queso** and the new Bs 8,50 price on Salteña de carne.

**Decir:**
> Las categorías también se manejan aquí: cada una con su nombre y su color, que es el que se ve en la pantalla de pedidos. En Talonarios se ven todos los números del día, emitidos y anulados, sin saltos. Y en Ajustes, el encargado decide cómo se ordenan los pedidos: los listos primero, para entregar sin demoras, o los nuevos primero, si el mostrador también organiza la cocina. Al volver a pedidos, los cambios ya están: la cola en el nuevo orden, la nueva categoría y el producto nuevo en Populares.

**Se ve:**
- The queue with the Nuevo orders on top.
- The new green Desayunos pill.
- Salteña de queso in Populares, and Salteña de carne at Bs 8,50.

Alt+Shift+R puts the order back to Listos primero.

## Closing (≈ 15 s)

**Do:** Nothing. Hold on the order screen.

**Decir:**
> Así funcionará el sistema: rápido en el mostrador, claro en la cocina, y con todo bajo control para el encargado.

Then press **Alt+Shift+R** and record the same script in the other theme.

---

## Checking only (not for recording)

- `index.html?debug` (or `#debug`) shows an error counter in the corner. It should stay at 0 through the whole script.
- `index.html?selftest` runs the whole script automatically in a moment and shows a result panel. Expect "SELFTEST PASSED — 101/101 ok".
- `index.html?selftest=live` runs it at human speed with animations on, so you can watch it.
- `index.html?selftest=<step>` stops at a step and leaves the screen there. Use it for stills. The steps are:
  - `note`, `bar`, `toast`, `dup`, `more`, `cancel`
  - `ticket`, `printed`, `soldout`, `search`, `pin`, `pinwrong`
  - `items`, `itemerrors`, `itemform`, `categories`, `catform`, `talonarios`, `settings`
- All the options also work after `#` instead of `?`.
- With reduce-motion turned on in the system, all animations are off and every step is instant.
