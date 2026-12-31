# Pending checks

Checks that need a person, another computer or a push, collected from every change. Tick an item here when it passes, and also tick the task it names. If one fails, write what happened under it.

Last updated: 2026-12-31 (`sales-export`).

## Before you start

- **Use a fresh build.** Installers built before `first-time-setup` don't have the setup or the restaurant's name. Take them from the CI run, or build with `npx tauri build`.
- **Go through the setup, and write the recovery code down.** A new installation opens in it: *Empezar de cero*, the restaurant's name, the backup folder (*Elegir más tarde* is fine, except for section 9) and the first *Encargado*. It ends in *Administrar*. From then on the app asks *¿Quién está atendiendo?* every time it opens, and *Administrar* asks for that PIN. It also asks again after 5 minutes without use.
- **Create a category before the restore checks.** A database without categories, items or orders counts as empty, and the app never offers an empty backup as *Restaurar la copia más reciente*. In the app: *Administrar* → *Categorías* → *Nueva categoría*, for example *Sopas*.

## 1. CI (needs a push)

*`persistence-and-backups` tasks 9.1 and 10.3*

- [ ] The run is green on Linux and Windows.
- [ ] Its artifacts include the `.exe` (Windows), and the `.deb` and AppImage (Linux).

## 2. Windows PC with no internet

*`persistence-and-backups` task 10.2; also closes `app-foundation` task 9.2. The most important one: neither the Windows installer nor the restart after a restore has ever been run.*

Install and start:

- [ ] The installer works offline and without administrator rights.
- [ ] The header doesn't show *Sin conexión, reintentando…*.
- [ ] It opens in the setup: do the clean start of section 9 now, before entering anything else.
- [ ] The database is in `%APPDATA%\bo.restaurante.pedidos\`.
- [ ] Opening the app a second time focuses the open window.
- [ ] No firewall prompt appears.

Backups and restore:

- [ ] Do all of section 4 here too.

Uninstall:

- [ ] Uninstall with the default options: the data folder is still there.
- [ ] Install again: the same data opens.

## 3. Debian or Ubuntu computer: the `.deb`

*`persistence-and-backups` task 10.1. The development laptop (CachyOS) can't install a `.deb`. The AppImage was checked there on 2026-12-25: backup, restore, restart and backup at close.*

- [ ] `sudo apt install ./Pedidos_0.1.0_amd64.deb` installs it and it opens.
- [ ] Do all of section 4.
- [ ] `sudo apt remove pedidos`: `~/.local/share/bo.restaurante.pedidos/` is still there.
- [ ] Install again: the same data opens.

## 4. Backups with a real USB stick

*Part of tasks 10.1 and 10.2.* Finish the setup and create a category first (see "Before you start"). *Administrar* asks for the manager's PIN each time.

- [ ] Choose a folder on the stick with *Elegir carpeta…* and save.
- [ ] Close the app: a backup appears on the stick.
- [ ] Open it, unplug the stick, click *Hacer copia ahora*: an error in Spanish, and the app keeps working.
- [ ] Plug it back in. Create a second category, for example *Bebidas*, and restore the older backup: the app restarts by itself.
- [ ] Choose the manager's name in *¿Quién está atendiendo?*. The notice is only shown to managers.
- [ ] The notice names that backup and offers the *Antes de restaurar* copy. `pedidos.before-restore.db` is in the data folder.
- [ ] *Restaurar la copia más reciente*, and the manager's PIN: the app restarts and both categories are back.
- [ ] *Seguir con estos datos*: the notice goes away, and stays away after reopening and choosing the manager's name.

## 5. Reduced motion

*`app-foundation` tasks 6.7 and 9.1, `order-registration` task 10.4, and `order-queue` task 9.5.*

Turn on the setting, then open a dialog in the app and close it: it should appear and go away with no zoom or fade. In the PIN pad, a wrong PIN doesn't shake, and a right one opens *Administrar* at once, without *PIN correcto*. Register an order: its card appears without sliding, and *Deshacer pedido* counts the seconds, from (8) down, instead of showing a bar. Add the first dish of an order: the order is in its place at once, without sliding *(since `ui-redesign`)*, and so are the dishes and the categories *(since `ticket-and-motion-fixes`)*. Click *Imprimir* in a ticket: no printer moves, and it says at once that it was a simulation. Move an order: its card is in its new place at once, without a ring, and *Deshacer* counts from (5) down. The same with *Llegó* on a reservation, and a reservation that was just taken doesn't glow.

- [x] Linux: animations off in the desktop settings (`gsettings set org.gnome.desktop.interface enable-animations false`; set it back to `true` afterwards). Passed on 2026-12-27 in the packaged app: changing category, registering, the undo countdown, the PIN pad, a wrong and a right PIN, and moving an order and undoing it. It only works with the app on Wayland. Under X11 it doesn't see that setting.
- [ ] Windows: Settings → Accessibility → Visual effects → Animation effects off.

## 6. Look and shortcuts

*`visual-theme` tasks 6.2 and 6.4.*

Linux (everything else in this section passed there on 2026-12-25):

- [ ] Turn the mouse wheel while holding Ctrl: the size doesn't change. It couldn't be simulated; the unit test passes.

Windows, in the installed app, on the PC with no internet from section 2:

- [ ] With the PC never connected, the titles (*Pedidos*, *Pedidos de hoy*) are in Cormorant Garamond, thin and with small strokes at the ends, and the rest is in Jost, plain and round. Compare it with the text in Windows' own Settings window: the letters should look different. *(Changed by `ui-redesign`: it was Inter.)*
- [ ] Set Windows to dark (Settings → Personalisation → Colours): the app stays light.
- [ ] Click the moon in the header: everything turns dark. Close and reopen: still dark. Click the sun to go back.
- [ ] Right-click a heading, a button and an empty area: no menu. Drag across text: nothing is selected.
- [ ] Outside fields, these do nothing: F5, Ctrl+R, Ctrl+Shift+R, Ctrl+F, Ctrl+P, Ctrl+S, Ctrl+U, F3, F7, Ctrl and +, Ctrl and −, Ctrl+0, Ctrl+wheel.
- [ ] In *Días que se guardan*: right-click opens the menu, and Ctrl+A, C, V, X and Z work. (On Linux Ctrl+Z does nothing in any field: the system's web engine doesn't support it.) F5 doesn't lose what was typed.
- [ ] Tab through *Copias de seguridad* and a dialog: every button and field shows the gold ring.

## 7. Menu screens on Windows

*`menu-catalog`. All of it except the screen reader, which hasn't been tried anywhere, passed on Linux on 2026-12-25. Windows uses another web engine, and dragging is what differs most between them.*

In the installed app, *Administrar* (with the manager's PIN):

- [ ] *Categorías*: create two or three. Drag one by its handle above another and drop it: it stays there, also after closing and reopening the app.
- [ ] While dragging, the row follows the mouse up and down only, no text gets selected, and the page scrolls when the row reaches the edge of a long list.
- [ ] Focus a handle with Tab, press Space, move with the arrows, press Space: the row stays there. Again with Esc instead of the last Space: it goes back.
- [ ] *Productos*: create an item with the price `12,5`: the field changes to `12,50` and the list shows *Bs 12,50*.
- [ ] Choose a category and drag an item. In *Todos* there are no handles.
- [ ] The star, and the *Disponible* / *Agotado* switch, change with one click.
- [ ] Open an item's form at 1366×768: the buttons at the bottom are in view, and the fields scroll above them.
- [ ] A screen reader (Narrator: Ctrl+Win+Enter) says the steps in Spanish while a row is moved with the keyboard.

## 8. PIN pad and locks

*`employees-and-access`. On Linux, sleeping was only simulated, by pausing the app for more than 5 minutes.*

In the installed app on Windows:

- [ ] The pad works with the mouse, the number row and the numeric keypad. Backspace deletes a digit.
- [ ] A wrong PIN: the card shakes, turns red for about a second and says *PIN incorrecto*. The right one: it turns green, the check draws itself, and *Administrar* opens.
- [ ] *Administrar* → *Empleados* → *Nuevo empleado*, type a name, and don't touch anything for 5 minutes: the pad covers it. After the PIN, the name is still there.
- [ ] Again, but put the PC to sleep for more than 5 minutes: on waking, the first click or key only shows the pad.
- [ ] Make the window as short as it goes: the whole pad is in view, from its title to *Olvidé mi PIN*, without the padlock. The same at 125% scale (Settings → System → Display) on a 1366×768 screen.
- [ ] In a PIN field of the employee form, Windows doesn't offer to save the PIN as a password.
- [ ] *Ajustes*: turn on *Pedir PIN para usar la aplicación* and a lock after 1 minute, and save. After a minute without use the app asks who is working, and then for that person's PIN.
- [ ] With Narrator, the pad says how many digits are typed and whether the PIN was right, and never says the digits.

- [x] Follow the repair in [`lost-pin.md`](lost-pin.md) once, with test data. Passed on Linux on 2026-12-25, in the packaged app, from closing it to getting in with the old *Encargado*'s new PIN.

On the development laptop (Linux):

- [ ] Open *Administrar*, suspend the laptop for more than 5 minutes and wake it: the pad is there before anything can be used.
- [x] In a fresh build of the desktop app, change a price and save it. Passed on 2026-12-26, while checking `pin-free-mode`.
- [ ] Click the name in the header: the list reads well. Its small text went from 14 to 16px after the last screenshots.

## 9. First-time setup on Windows

*`first-time-setup`. It was checked on Linux on 2026-12-25; what differs on Windows is the folder picker, the restart and a real USB stick.*

A clean start, on a PC where the app has never been used:

- [ ] It opens on *¿Cómo quiere empezar?*, without *Administrar* in the header.
- [ ] *Empezar de cero*, type the restaurant's name, *Continuar*. Close the app and open it again: it is at *¿Dónde se guardan las copias de seguridad?*, and *Atrás* shows the saved name.
- [ ] *Elegir carpeta…* opens Windows' own picker. Choose an empty folder on the USB stick and click *Continuar*.
- [ ] Create the *Encargado*: the recovery code appears, and after *Ya lo anoté*, *Administrar* is open on *Productos*. A backup is on the stick and the header shows no warning.

Restoring, on a PC without data and with a stick that has backups made by the installed app on another PC:

- [ ] *Restaurar una copia*, choose the folder on the stick, *Buscar copias*: it names the newest copy, with its date and time.
- [ ] *Restaurar esta copia* → *Restaurar*: the app restarts by itself and asks *¿Quién está atendiendo?* with the employees of the copy. *Ajustes* shows the restaurant's name.
- [ ] No file was deleted from the stick.

Only covered by automated tests so far. On Windows or Linux, in the installed app without data:

- [ ] Choose a folder on the stick, unplug it, and then create the *Encargado*: *Administrar* opens as usual, and the header shows the backup warning.
- [ ] Put a file that isn't a backup in the folder, named like one (for example `pedidos-2026-12-25_100000.db`). *Restaurar una copia* → *Elegir otra copia*: it is listed as *No se puede leer; puede estar dañada*, without *Restaurar*.
- [ ] In the folder picker, click *Cancel*: the setup stays as it was.
- [ ] Double-click *Crear encargado*: only one is created.

Not tried anywhere:

- [ ] At 125% scale on a 1366×768 screen, choose a folder with older backups after *Empezar de cero*: *Restaurar esa copia* and *Continuar sin restaurar* can be reached by scrolling. In an 800×600 window they start below the edge.
- [ ] With Narrator, each step says its title or first field when it appears, and errors are read out.

## 10. Mode without PINs on Windows

*`pin-free-mode`. It passed on Linux on 2026-12-26, in the packaged app, before the design audit changed some layout and texts. Windows uses another web engine, and sleep wasn't tried on either.*

In the installed app, *Administrar* → *Ajustes*:

- [ ] *Usar sin PIN* → *Usar sin PIN*, and the PIN of an *Encargado*: it says *Modo sin PIN activado*. *Volver a pedidos* and *Administrar* again: it opens without a PIN.
- [ ] Set *Minutos para ocultar la pantalla* to 1 and click the *Guardar* below it. *Productos* → *Editar* on an item, change the price, and leave the pointer still on *Guardar cambios*. After a minute the whole window says *Pantalla oculta*, with nothing of the form in view.
- [ ] Click without moving the pointer: the form is back with the new price, and it hasn't been saved. A second click saves it.
- [ ] Again with the cursor in *Precio*, and press a number: the screen is back, the number wasn't typed, and the next one is.
- [ ] Again, and press Esc: the form is still open.
- [ ] Turn the mouse wheel instead: the screen is back. Moving the mouse alone doesn't bring it back.
- [ ] *Empleados* → *Editar*, type a new PIN twice and click *Guardar cambios*: the pad appears above the form, with *Esta acción necesita el PIN de un encargado*. *Cancelar*: the form is still there, as it was.
- [ ] Put the PC to sleep for more than a minute with a form open: on waking, the first click or key does nothing in the form.
- [ ] *Copias de seguridad* → *Restaurar* on a copy: the pad comes first, then *Restaurando…*, and the app restarts by itself. The mode is on or off as it was in that copy.
- [ ] *Ajustes* → *Volver a pedir PIN*, and the PIN: *Administrar* stays open, and asks for a PIN the next time.

On the development laptop (Linux):

- [ ] With the mode on, suspend the laptop for more than the minutes chosen and wake it: the first click or key only shows the screen.

What the design audit changed after the run by hand, only covered by automated tests so far. In a fresh build, on Linux or Windows, in light and dark:

- [ ] *Ajustes* → *Usar sin PIN*: the dialog shows two lists, and reads well. In an 800×600 window it scrolls down to its buttons.
- [ ] With the mode on, *Modo sin PIN* has the tag *Activado*, *Volver a pedir PIN* comes right below the text, and the minutes come after it with *Un número entero de 1 a 60.*
- [ ] *Volver a pedir PIN* → *Volver a pedir PIN* → *Olvidé mi PIN*: the button says *Cambiar PIN*. After *Ya lo anoté*, the pad says *PIN cambiado. Ingrese el PIN nuevo para terminar.*

## 11. Taking orders on Windows and on a touch screen

*`order-registration`. It passed on Linux on 2026-12-27, in the packaged app, at 1366×768 and 800×600, in light and dark. Windows uses another web engine, and a touch screen wasn't tried anywhere.*

In the installed app on Windows, with some dishes in the menu and one of them marked popular:

- [ ] Without clicking anything, type the start of a dish's name: it is searched. Esc brings the category back. Again right after changing the user in the header, and right after clicking *Para llevar*.
- [ ] With a Spanish keyboard, start the search with `ñ`, and with an accent (´ and then a vowel): the character appears in the search and the dishes are found.
- [ ] Search, tap a dish twice, and type another name: the bar has 2×, and the search is only the new name.
- [ ] Type a customer's name and press Enter: the order is registered. Type a dish right away: it is searched, and *Nombre del cliente* stays empty.
- [ ] Right-click a dish: *¿Marcar … como agotado?*. The same with the menu key and with Shift+F10 on a dish reached with Tab. After *Cancelar*, that dish still has the gold ring.
- [ ] Register an order twice for the same name: *¿Es un pedido repetido?* appears, and Enter goes to the existing one.
- [ ] *Deshacer pedido* shows a bar that shrinks for 8 seconds. The order is back in the bar, and #n says *Anulado*.
- [ ] Add a dish for *Rosa*, click *Editar* on another order, and double-click *Guardar cambios*: that order is saved, and *Rosa*'s is back in the bar without a number. The same with *Descartar*.
- [ ] Double-click *Registrar* for a name that already has an order: *¿Es un pedido repetido?* stays open.
- [ ] Right-click a dish in the middle of the window and double-click *Cancelar*: nothing is added. Double-click a dish: it adds two.
- [ ] At 125% scale on a 1366×768 screen, which is a window of about 1093 px: the order bar appears below the dishes, all of it in view, and names of dishes aren't cut in the middle of a letter.
- [ ] With Narrator, registering says *Pedido #n de … registrado* once, and doesn't read the seconds.

What the design audit changed after the run by hand on Linux, only covered by automated tests and off-screen screenshots so far (`order-registration` task 12.6). In a fresh build, on Linux or Windows, in light and dark:

- [ ] Open the note of a dish, choose *sin cebolla* and click *Registrar* without *Guardar*: the card has the note. Again, but click *Nombre del cliente* and type: the letters go in the name, and the note is on the dish.
- [ ] Add four dishes: the row above them says how many are *más arriba*, and it changes while scrolling. Hide the first one from *Administrar*: its line is in view, and the row says *Quite «…» para registrar*.
- [ ] Register several orders in a row: the cards in *Pedidos de hoy* don't jump while each one is saved.
- [ ] With a half-made order for *Rosa*, click *Editar* on another one and then *Guardar cambios*: the message ends in *Vuelve el pedido de Rosa*.
- [ ] Rest the pointer on a dish: a small text says *Clic derecho para marcarlo agotado*. It isn't in the way while taking orders.

On a touch screen, with any system:

- [ ] Press and hold a dish: the question appears after half a second, and lifting the finger doesn't add the dish. The next tap does.
- [ ] Without an order, the line under the categories says *Mantenga presionado uno para marcarlo agotado* instead of *Clic derecho…*.
- [ ] Choose a suggestion in a note and tap *Registrar* without *Guardar*: the card has the note.
- [ ] Scroll a long category with a finger that starts on a dish: nothing is added and the question doesn't appear.
- [ ] Tap two neighbouring dishes quickly, one after the other: both are added. The same with two neighbouring digits of the PIN pad. The app ignores the second click of a double click when it lands on another button, and a touch screen could take two quick taps close together for one.

## 12. The queue on Windows and on a touch screen

*`order-queue`. It passed on Linux on 2026-12-27, in the packaged app, at 1366×768 and 800×600, in light and dark, with real double clicks and a second client. Windows uses another web engine, and a touch screen wasn't tried anywhere.*

In the installed app on Windows, with five or more orders:

- [ ] *Empezar a preparar* on an order: its card slides to the *Preparando* ones with an amber ring, the others make room, and *Deshacer* shows a bar that shrinks for 5 seconds. Click it: the order is back in its place.
- [ ] Scroll *Pedidos de hoy* halfway and double-click the next step of several orders, one after the other: each one moves a single step, and no other order moves.
- [ ] Hold Enter down on a next-step button reached with Tab: the order moves one step. (The key's repeats could only be simulated.)
- [ ] Click *Empezar a preparar* on an order with the mouse and press Enter: it moves one step only.
- [ ] The texts of the buttons fit on the cards at 125% scale on a 1366×768 screen, and nothing scrolls sideways. With enough orders for a scrollbar, *Empezar a preparar* still has room on both sides.
- [ ] Double-click **⋯**: its menu stays open. Click it again a moment later: it closes.
- [ ] **⋯** → *Anular pedido*, with the mouse and with only the keyboard (Tab, Enter, the arrows, Esc). After *Volver*, **⋯** has the gold ring.
- [ ] Open **⋯** and type letters: no dish is searched. Close it with Esc and type: now they are.
- [ ] With a Spanish keyboard, search an order with `ñ` and with an accent (´ and then a vowel) in *Buscar por nombre o número*: it is found, and the dishes don't change. Esc, and type a dish: it is searched.
- [ ] Scroll the queue halfway and search *1*: the results start at the first one. (Changed after the run by hand on Linux, so only covered by an automated test.)
- [ ] Search an order of another day: its date is next to the number, and the name is whole on the line below.
- [ ] Register an order while the end of the new ones is out of view: the list scrolls to it, with its whole card in view.
- [ ] Leave the app open with an order that was just marked *Entregado*: after 10 minutes it fades out of *Terminados* by itself.
- [ ] With Narrator, a move says *Pedido #n: Preparando* once and doesn't read the seconds, and the next-step button says which order it is for.

On a touch screen, with any system:

- [ ] Tap the next step of an order, and then quickly the one of the card next to it: both orders move. The app ignores the second click of a double click when it lands on another button, and a touch screen could take two quick taps close together for one.
- [ ] Tap **⋯**: the menu opens and stays open. Scroll the list with a finger that starts on **⋯**: the menu shouldn't open.
- [ ] Scroll the list with a finger that starts on a next-step button: the order doesn't move.
- [ ] In *Anular pedido*, the on-screen keyboard doesn't cover the suggestions or the buttons.

## 13. Tickets and *Talonarios* on Windows, a phone and a USB stick

*`talonarios`. It passed on Linux on 2026-12-27: the packaged app on a display of its own, with the system's save dialog and `pdftotext`, and the layout at 1366×768 and 800×600 in light and dark. Windows uses another web engine, another save dialog and another monospace font.*

In the installed app on Windows, with a few orders, one of them cancelled and one undone:

- [ ] **⋯** → *Ver ticket* on an order in progress, a finished one and one found in a search: the paper is in Consolas, the amounts are aligned at the right, and the rules are as wide as the text.
- [ ] *Generar PDF* opens Windows' own dialog with a name like *talonario-2026-12-27-N4.pdf*. Save it: the dialog of the ticket says *PDF guardado: …* and the file is there.
- [ ] Save it again with the same name: Windows asks whether to replace it. Type only *carla*: it is saved as *carla.pdf*.
- [ ] Open the PDF in a program that locks it, such as Adobe Reader, and save it again with the same name: *No se pudo guardar el PDF…*. The file is as it was, and no `.partial` is left in the folder.
- [ ] Double-click *Generar PDF*: one save dialog. Cancel it: nothing is said, and the ticket is still open.
- [ ] *Administrar* → *Talonarios* → the button with the date: the calendar is in Spanish and starts on Monday, also with Windows in English. Go around it with the arrows, PageUp and PageDown, pick a day with Enter, and leave it with Esc.
- [ ] At 125% scale on a 1366×768 screen: *Generar PDF* and *Cerrar* are in view with an order of 20 dishes, and neither *Talonarios* nor *Ajustes* scrolls sideways.
- [ ] *Ajustes* → *Ticket*: change the texts and choose *58 mm*, with a ticket open in another client if there is one. *Guardar*, and open a ticket: it has them.

The PDF files, with one of 80 mm and one of 58 mm made by the app:

- [ ] In Edge on Windows: the letters are all of the same width, with accents, *N°* and *€*, and the amounts are aligned. The file has no font of its own and counts on the reader's Courier.
- [ ] On an Android phone and on an iPhone, for example sent by WhatsApp: the same.
- [ ] The text can be selected and copied.

With a USB stick, on any system:

- [ ] Choose a folder on the stick in the save dialog, and take the stick out before pressing *Save*: *No se pudo guardar el PDF…*. Put it back: *Generar PDF* works again.

With a screen reader (Narrator, or Orca on Linux):

- [ ] In a ticket it reads the lines and skips the rules, and it says *PDF guardado: …* or the error by itself.
- [ ] In the calendar it says the whole day, such as *sábado 5 de diciembre*, and which one is chosen.

Only covered by automated tests so far. In a fresh build, on Linux or Windows:

- [ ] After the run by hand on Linux, the code of the ticket, of the loading and of *Generar PDF* was split into smaller parts, without changing what it does. Open a ticket with a header and a footer, save it, and save it again with the same name: all as before.
- [ ] With enough orders for a scrollbar, cancel the first one: the queue stays where it is, and doesn't jump down to *Terminados*. Tab then goes on from that order's **⋯**.
- [ ] With a ticket open, cancel that order from a second client, and then change the restaurant's name: the open ticket shows both, without closing it.
- [ ] Leave *Talonarios* open on today past 04:00: within two minutes it shows the new day, without orders. With another day chosen, it stays on that one.
- [ ] Open *Administrar* from *¿Quién está atendiendo?* without choosing anyone, and click *Generar PDF* in a ticket: it says to choose who is working first, and no save dialog opens.
- [ ] Click *Generar PDF* and, with the system's save dialog open, try to close the ticket with Esc and with *Cerrar*: it stays open. Cancel the save dialog: both close it again.
- [ ] Save a ticket to a slow USB stick: from when the place is chosen until it ends, the button says *Guardando PDF…*.
- [ ] With data that has no restaurant name (a copy from before `first-time-setup`), the ticket starts with the header text, and its dialog says that the name is missing.

## 14. Reservations on Windows, on a touch screen and with a screen reader

*`reservations`. It passed on Linux on 2026-12-28, in the packaged app with data from the version before: tables, reservations, hours, search, statuses with their undo, an order from an arrival, a backup and its restore, and a whole reservation with only the keyboard. The layout was checked at 1366×768 and 800×600, in light and dark, with 30 reservations and 40 tables. Windows uses another web engine, and neither a touch screen nor a screen reader was tried.*

In the installed app on Windows, updated from a version without reservations:

- [ ] The menu, the orders and the employees are as they were. *Reservas* says that tables are needed first, and *Agregar mesas* asks for the PIN and opens *Mesas*.
- [ ] Create three tables, and reorder them by dragging and with the keyboard (Space, the arrows, Space).
- [ ] *Nueva reserva*: type *20*, *2030* and *20.30* in *Hora*. The box below says the day, the time and *Cena* each time, and Windows shows no list of old values under the field.
- [ ] Click the clock in *Hora* and choose *20:00*: the list closes, and the box below says the day, the time and *Cena*. It is the same look and the same place as the calendar's *(since `reservation-time-picker`, as the other checks of the list of times)*.
- [ ] Open the list with Enter, move with the four arrows, choose with Enter, and leave it with Esc: only the list closes, and the form stays with what was typed.
- [ ] In the form, open the calendar with Enter, go to another day with the arrows, change month with PageDown, choose with Enter, and leave it with Esc: only the calendar closes, and the form stays with what was typed.
- [ ] Type a name with `ñ` and with an accent, and find that reservation by a part of it without the accent. Find it also by a part of its phone number, with and without spaces.
- [ ] Double-click *Reservar*: there is one reservation. Double-click *Llegó*: it says *Llegó*, and no order starts.
- [ ] *Llegó*, *No vino* and *Cancelar reserva*, each with its *Deshacer*: the bar shrinks for 5 seconds.
- [ ] *Horario* of a day with a dinner reserved: turn *Cena* off, read how many are left out, and *Guardar igual*. The reservation says *Fuera de horario*, and *Volver al horario habitual* takes it away.
- [ ] *Administrar* → *Ajustes*: turn off the *Cena* that has a reservation and double-click *Guardar*. The question about the ones left out stays open.
- [ ] At 125% and at 150% scale on a 1366×768 screen: the header with *Copias de seguridad sin configurar* in view, a day with ten reservations, the form with its tables, and the calendar and the list of times in the form. Every button can be reached and nothing scrolls sideways.
- [ ] Leave *Reservas* open on today past 04:00: it shows the new day.

On a touch screen, with any system:

- [ ] Scroll the list with a finger that starts on *Llegó* and on **⋯**: nothing is marked and no menu opens.
- [ ] Tap *Llegó* on two reservations, one right after the other: both are marked. The app ignores the second click of a double click when it lands on another button.
- [ ] In the form, the on-screen keyboard doesn't cover the field that is being typed in, and the tables and *Reservar* can be reached by scrolling.
- [ ] Choose and take away several tables with the finger, and choose a day in the calendar and a time in the list.

With a screen reader (Narrator, or Orca on Linux):

- [ ] The button in the header says *Reservas: 3 por llegar hoy*. While its screen is open, it is said as the current page.
- [ ] After typing the time it reads the whole date, the time and the shift by itself, and not again with each letter of the other fields.
- [ ] The list of times says *Almuerzo* or *Cena* when it goes into each one, and which time is chosen.
- [ ] Each table is read with its name, its seats and whether it is chosen. When another window takes the chosen one, it says so by itself.
- [ ] *Llegó*, *Empezar pedido* and **⋯** say which reservation they are for. A change of status is said once, without the seconds.
- [ ] The error of a time outside the hours is read with its field.

Only covered by automated tests so far. In a fresh build, on Linux or Windows:

- [ ] With the form open and a table chosen, reserve that table from a second client: it is no longer chosen, and the form says which one it was.
- [ ] Take a reservation while the laptop goes to sleep or the backend stops: the form keeps everything and says that it may not have been saved. *Reservar* again: there is one.

`reservations` also changed something in the screens from before: closing the form of a category, a product or an employee, or a question such as the one of the PIN-free mode, gives the focus back to the button that opened it. In a fresh build:

- [ ] Open and close each of them with only the keyboard: the ring is on that button again, and the page doesn't jump.

## 15. The new look on Windows and on the restaurant's laptop

*`ui-redesign`. It passed on Linux on 2026-12-28: every screen at 800×600, 1024×768, 1280×800, 1366×768 and 1920×1080, in light and dark, and an order from start to end in the packaged app. Neither Windows, nor the restaurant's laptop, nor a touch screen was tried.*

In the installed app on Windows:

- [ ] Open a dialog over the order view: what is behind it is blurred and barely shows. It opens and closes without jumps.
- [ ] The gradients of the buttons have no lines or steps, and the edges of the round buttons are clean, also at 125% and 150% scale.
- [ ] Two quick clicks on the first dish of an order, one at the left and one at the right end of the menu: the order appears with 2×, and nothing else is pressed. The same on **−** when it is the last dish: the order goes away and no dish is added.
- [ ] Make the window narrower and wider while typing a customer's name, past 1280 px: the order goes from the side to below the dishes and back, with the name, and the field keeps the focus.
- [ ] In *Administrar*, the gold mark slides to each section that is clicked.

On the restaurant's laptop, whatever its system:

- [ ] **The blur of the dialogs.** Open and close *¿Marcar … como agotado?* several times with a full menu: if it isn't smooth, tell whoever maintains the app. Turning the blur off is one line (`openspec/changes/archive/2026-12-28-ui-redesign/design.md` §6).
- [ ] **The small text,** read from where the receptionist stands: *Reservas* and *Administrar* in the header (13 px), the notes of an order (13 px) and the description of a dialog (14 px). Also the thin titles. In the light of the counter, in light and in dark.
- [ ] **The gold and the amber.** The main button, a chosen category and a warning can be told apart at a glance.

On a touch screen, with any system:

- [ ] Two quick taps on the first dish of an order: the order has 2×. Tap one dish and quickly another one: the order has both.
- [ ] The − and + buttons of a line are easy to press with a finger. They look smaller than before (34 px), but 40 px respond.

## 16. Dialogs, the menu and the ticket on Windows

*`ticket-and-motion-fixes`. It passed on Linux on 2026-12-29: in the web engine of the app at 1366×768, 1024×768 and 800×600, in light and dark, with 3, 12 and 40 dishes, and with reduced motion. Also in Chromium, which has the same engine as the app on Windows. This is what was reported from Windows, so it has to be seen there.*

In the installed app, opened from its icon. **Not in the window of `npm run demo:video`:** that one is Microsoft Edge without tabs or an address bar, and it looks the same.

- [ ] ***Generar PDF* opens Windows' save dialog.** It was reported missing on Windows. The likely cause is that it was looked for in the window of `npm run demo:video`, which is a browser, where the button was hidden until now. If the installed app says *PDF descargado: …* instead of opening the dialog, it doesn't recognise its own window: tell whoever maintains it.
- [ ] *Imprimir*: the printer appears, the ticket comes out of it in small steps, and at the end it says that it was a simulation. The dialog doesn't jump when the printer appears.
- [ ] Open and close a few dialogs, also in *Reservas* and in *Administrar*: each one grows out of its button and goes back into it, smoothly. With the keyboard too: Tab to *Nueva reserva*, Enter, and Esc.
- [ ] Press Esc in a dialog and click something behind it right away: it works at the first click.
- [ ] Tap the first dish of an order, in a category with few dishes and in one with many: the dishes and the categories glide to their place while the order slides in, without blinking or stretched letters. Tap **−**: they glide back.
- [ ] Two quick clicks on the first dish: 2×. A click on another dish while everything moves: that one.

In a browser (README, *UI in a normal browser*, or the window of `npm run demo:video`):

- [ ] *Generar PDF* downloads *talonario-…-N….pdf*, and it opens.

## 17. *Ventas* on Windows, on a touch screen and with a screen reader

*`sales-metrics` task 7.5. On Linux all of it was checked on 2026-12-31: a day added up by hand from *Talonarios*, an order edited, one cancelled and one registered after midnight, the locks, only the keyboard, 800×600 to 1920×1080, light and dark, and reduced motion.*

Windows, with some orders in the app:

- [ ] At 125% and at 150% scale, *Administrar → Ventas* has no sideways scrolling, and no label of a chart touches the next one. Try *Este mes* and two whole months in *Otras fechas*.
- [ ] The bars are sharp, and the background of the chosen one is as tall as the chart.
- [ ] The two calendars of *Otras fechas* open inside the window.
- [ ] In *Ver pedidos* only the list scrolls, and *Cerrar* stays in view.
- [ ] Add up one day from *Talonarios* and compare it with *Ventas*: the total, the orders and the *anulados*.

The restaurant's laptop:

- [ ] A year in *Otras fechas* appears in about a second or less. It took 0.15 seconds of work on the development laptop. If it takes longer, *Cargando…* appears and the old figures fade until it arrives.
- [ ] While that year loads in one window, registering an order in another one doesn't feel slow.

A touch screen:

- [ ] Touching a bar chooses it, and the line below says what it has. A low bar is as easy to touch as a high one.
- [ ] Sliding a finger up or down over a chart scrolls the page.
- [ ] With two months in view, the bars are too narrow for a finger: *Ver como tabla* has to be enough.

A screen reader (Narrator or NVDA on Windows):

- [ ] Going through a chart, it says the day, the amount and the orders of each bar, and which one is the chosen one.
- [ ] Choosing another period, it says the new days. If it takes long, it says *Cargando…* first.
- [ ] After the PIN in *Ver ventas*, it says the period that has the focus.

## Decisions to make

Before anyone at the restaurant uses `ui-redesign` (2026-12-28):

- [ ] **Show the restaurant the new look, *Elegante*,** with an order made from start to end, in light and dark. It was built before they saw it, and it is the first design that they will see. Write in [`design.md` §10.6](design.md#106-redesign) the date and what they ask to change. *(Task 1.1.)*

Not checks, but found while testing backups:

- [ ] **Undoing a restore offers to undo again.** After an undo, the newest file is the *Antes de restaurar* copy just made, so the notice calls it "más reciente" although its data is older. Suggested: stop offering that copy after an undo (small spec change).
  The same happens with any backup taken after a restore: the notice then offers a copy of the data already in use. Seen on 2026-12-25 after restoring a backup from before employees, because the setup ends with a backup. Counting only backups from before the restore, and not the *Antes de restaurar* copy of an undo, would cover both.
- [ ] **Laptop clock jumping far forward.** The next backup would delete the older history. Decide whether it needs a guard.

Found by the design audit of `visual-theme` (2026-12-25). They were there before it and change behaviour or texts of the backups feature, so they weren't fixed in it:

- [ ] **The "versión más nueva" startup error also says to reopen the app,** which can't fix it.
- [ ] Smaller ones: *Guardar* in «¿Guardar menos días?» could say *Guardar menos días*; *Hacer copia ahora* competes with *Guardar* while editing; *Guardar*, *Seguir con estos datos* and *Restaurando…* could show progress; Copias de seguridad stays blank if its data doesn't load; "servidor interno" is jargon.

Found while finishing `employees-and-access` (2026-12-25):

- [ ] **A recovery code left on screen stays there** when *Administrar* or the app locks, partly visible behind the pad. Hiding it could lose a code nobody has written down. Decide whether that is acceptable.
- [ ] Optional: run `/design-audit` on the new screens. Only the automatic lint has reviewed them.

Found while finishing `first-time-setup` (2026-12-26):

- [ ] Optional: run `/code-review` and `/design-audit` on the setup. Neither has been done.

Found while testing `pin-free-mode` (2026-12-26). It was there before:

- [ ] **Closing any dialog loses the keyboard's place.** After *Cancelar* or Esc, Tab starts again from the top of the window instead of from the button that opened the dialog. Seen on Linux in the packaged app, for example with *Nueva categoría*. Radix gives the focus back only to its own `DialogTrigger`, which the app doesn't use. Fixing it in `src/components/ui/dialog.tsx` would cover every dialog.
- [x] **A test failed now and then.** *explains why a category with visible items can not be hidden*, and in `items.test.tsx` *shows a hidden category at the category or at the visibility* and *shows any other failure in the form*. Fixed on 2026-12-27. They looked for the focus as soon as the error was in the page, but React moves it a moment later. Under load that failed about once in 38 runs. Now they wait with `settle()`, and passed 1,500 runs under the same load.

Found in `pin-free-mode` itself (2026-12-26):

- [ ] **A screen reader can still read what is under *Pantalla oculta*.** The cover only hides it from view. The mode doesn't promise more, but decide whether that is acceptable.
- [ ] Optional: run `/code-review` on it. It decides what needs a PIN, and only `/design-audit` has reviewed it.

Found while doing `order-registration` (2026-12-27):

- [ ] **The same edit sent twice.** If the answer to *Guardar cambios* is lost, the changes are saved, but clicking again says that the order changed and only offers *Descartar*. Nothing is lost or saved twice, but the message can confuse. Registering doesn't have this problem, because it carries a key.
- [x] Optional: run `/code-review` and `/design-audit` on it. Both were done on 2026-12-27. What the first found is fixed, and so are the serious and medium findings of the second.
- [ ] The minor findings of that design audit, all in the order view unless it says otherwise:
  - **Bar:** a note is gold there and amber on the card. The red edge of a line that can't be sold is faint in dark (2.5:1). Long notes are cut to one line. When an edit is refused, the message doesn't name *Descartar*, the only way out.
  - **Messages:** *Deshacer pedido* doesn't show that it is working, and can't be closed before its 8 seconds.
  - **Menu:** a dish already in the order looks the same with the pointer on it. The search has no button to clear it, and its results aren't announced to screen readers. The tiles start 8px further in than the pills and the bar. The menu and *Pedidos de hoy* are blank until they load.
  - **Texts:** marking a dish sold out during an edit says that it was taken out even when some of it stays. In *Ajustes*, *Minutos para avisar de un pedido repetido* can be understood backwards, and a failed load there talks about today's orders.
  - Some spacing isn't in the scale of `DESIGN.md` (`px-3.5`, `px-5`, `gap-5`).
- [ ] **A click just as *Deshacer pedido* disappears** adds the dish that was behind it. It is a single click, so ignoring double clicks doesn't cover it. The extra dish shows in the bar and − removes it. Decide whether that is acceptable.

Found while doing `order-queue` (2026-12-27):

- [x] **A double click on ⋯ opened the menu and closed it again.** Decided and fixed on 2026-12-27: the second click is ignored, as on the other buttons. Checked in WebKitGTK with real mouse events.
- [x] `/code-review` and `/design-audit` were done on 2026-12-27. The three findings of the first, and the serious and medium ones of the second, are fixed.
- [ ] The minor findings of that design audit:
  - **Cards:** when an edit is set aside, nothing says why the buttons of that order are grey. *Editar* looks as strong as the next step. The next step and *Anular pedido* only show that they are working with the mouse pointer.
  - **Messages:** moving or cancelling an order takes away an error about another one. *No se pudo deshacer el pedido…*, of a registration, says to press a button that goes away before the message.
  - **Search:** a delivered order that was found shows when it was registered, not when it was delivered. The small card in *Terminados* does. With more than 50 results it says to write more of the name, which doesn't help with a number.
  - **Keyboard:** *Deshacer* is far from the cards with Tab, and the focus is lost after *Marcar entregado*.
  - **Dates:** the bar says *Editando el pedido #12* without the date when it is of another day.
  - ~~**Motion, from before:** toasts take 200 ms and dialogs grow from their centre in 200 ms.~~ Fixed: messages take 250 ms since `ui-redesign`, and dialogs grow out of their button since `ticket-and-motion-fixes` (2026-12-29).

Found while doing `talonarios` (2026-12-27):

- [ ] **A name typed without `.pdf` that is already taken** is refused with the general text, which talks about the folder and another program and doesn't say that the name exists. It only happens on Linux, where the system's dialog doesn't add the ending. A text of its own would need another error code.
- [ ] **The dialog of *Usar sin PIN* doesn't mention the ticket.** It says that anyone can change the menu, the prices and the restaurant's name. They can also change the ticket's texts and paper width.
- [ ] **With the keyboard, *Hoy* and *Día siguiente* go grey under the focus** when they reach today, so the next Tab may start from somewhere else. Read in the code, not tried. The same happens with *Mes siguiente* in the calendar.
- [ ] **In an 800 px wide window, *Talonarios* leaves about 100 px for the customer,** so a long name or reason takes many lines. Nothing is cut and nothing scrolls sideways. From 1024 px on there is room.
- [ ] **A PDF that is written but can't be recorded,** for example with the database locked by another program: the window says that something went wrong although the file is there. Accepted in the design, because the other order would record files that don't exist. Trying again replaces it.
- [ ] **Files over the 250-line limit.** New: `ticketsScreen.test.tsx`, with 255. Eleven that this change touched were already over it, the longest being `backend/tests/orders.rs` (about 1,460), `queue.test.tsx` (885), `backend/src/orders.rs` (749) and `es.ts` (690). Decide whether to split any.
- [x] Optional: run `/code-review` and `/design-audit` on it. Both were run on 2026-12-27. The review found one thing, already fixed: the ticket could be closed while its PDF was being saved, and then nothing said whether it had failed. The audit found nothing serious, and most of it was fixed the same day. What was left is below.

Left by the design audit of `talonarios` (2026-12-27):

- [ ] **The ticket's text is 14 px,** chosen in `DESIGN.md`, which also says that body text is never under 16. With 16 the paper would scroll sideways in an 800 px wide window, and from 1024 px on there is room. Suggested: 16.
- [ ] **Who to tell when numbers are missing.** The warning says *avise a quien instaló la aplicación*. Confirm that it is the right person.
- [ ] **What was typed in *Ajustes* and not saved is lost without a word** on *Volver a pedidos*. All its sections work like that, but the texts of the ticket are the longest. Suggested: one change for all of them, that says *Cambios sin guardar* or asks on leaving.
- [ ] Smaller ones: *Reintentar* in *Talonarios* shows the last day that loaded until the answer arrives; the error of a text that is too long doesn't say how much to cut, and only the first of the two is marked; the badge in the ticket is the status of the order (*Nuevo*) and the table says *Emitido*, without saying which is which; *Sin saltos en la numeración* could be *No falta ningún número* (it is in the spec); the text of a PDF that can't be saved doesn't fit a full disk or a folder without permission.

Found while doing `ui-redesign` (2026-12-28):

- [ ] **In an 800 px wide window, *Productos* scrolls sideways** (147 px) to reach *Disponible* and *Editar*. It was there before, with 166 px. From 1024 px on it fits.
- [ ] **With the keyboard, removing the last dish leaves the focus nowhere:** the order goes away with its **−** button, and the next Tab starts from the top. Registering has always done the same, on purpose, so that what is typed next is searched. Suggested: the tile of that dish.
- [ ] Optional: the part of the design audit that needs judgement, on one screen at a time. Only the automatic one was run on the whole app, without findings. Every screen was compared with its drawing instead.

## For later changes

Left open on purpose. Each one belongs in the proposal of the change it names.

- [x] **`order-registration`**: the current user on each order, sold out without a PIN, the half-made order kept when the app locks, and the reduced-motion check on Linux. Done on 2026-12-27.
- [x] **`order-queue`**: *Deshacer pedido* goes away, and an edit can only be discarded, when an order stops being *Nuevo*. Done on 2026-12-27, in the packaged app and a second client: also that the edit can be saved again once the move is undone.
- [x] **`talonarios`**: print the restaurant's name on the ticket. Data from before `first-time-setup` can have none. Done on 2026-12-27: without a name the ticket starts with the header text, and its dialog says that the name is missing.
- [ ] **The rest of *Ajustes***: business day start (from the next business day), with the change that needs it.

Questions for the restaurant are in [`design.md` §10](design.md#10-open-questions).

## 18. *Exportar a Excel* on Windows, in Excel and with a screen reader

*`sales-export` task 6.5. On Linux all of it was checked on 2026-12-31 in the packaged app, with invented orders: today, a month and other dates compared figure by figure with *Ventas*, the rows of a day with *Talonarios*, 50,000 orders while another window registered some, only the keyboard, light and dark, 1366×768 and 800×600. Reduced motion was checked in the same web engine, outside the packaged app. The file was opened in LibreOffice and never in Excel.*

Windows, with some orders in the app, in *Administrar → Ventas*:

- [ ] *Exportar a Excel* opens Windows' save dialog, with the days in the suggested name. If it says *Archivo descargado: …* instead, the app doesn't recognise its own window: tell whoever maintains it.
- [ ] After saving, it says *Archivo guardado: …* below the button, and the file is in that folder.
- [ ] Write a name without `.xlsx`: the file has it anyway.
- [ ] Take a USB stick out while its folder is chosen in the dialog, and accept: it says that the file couldn't be saved, and the button works again.

Excel in Spanish:

- [ ] The file opens without offering to repair it, and without a warning other than *Vista protegida*, if it shows that one.
- [ ] The amounts say *Bs 1.234,50*, with the dot and the comma of the computer, and the days *20/12/2026*.
- [ ] In *Pedidos*, select several totals: Excel says how much they add up to. The sum of the column is the *Total vendido* of *Resumen*.
- [ ] In *Pedidos*, scroll down: the headings stay. Filter by *Anulado*, and sort by total.
- [ ] In *Resumen*, a category that sold very little says *menos de 1 %*, and no column says *####*.
- [ ] **Save over a file that is open in Excel:** export again with the same name, and accept replacing it. It says that the file couldn't be saved and to check that it isn't open in another program. The open file is as it was. Close it, and exporting works.

The restaurant's laptop:

- [ ] A year in *Otras fechas*: *Generando archivo…* lasts a few seconds at most. It took 0.7 seconds on the development laptop. Meanwhile, registering an order in another window doesn't feel slow.
- [ ] The same to a slow USB stick: it takes longer, and orders are still registered at once.

A screen reader (Narrator or NVDA on Windows):

- [ ] It reads *Archivo guardado: …* by itself when the file is complete, and also the error when it fails.
- [ ] While the file is made, it says that the button is busy or *Generando archivo…*.
