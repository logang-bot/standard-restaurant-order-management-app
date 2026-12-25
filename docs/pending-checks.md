# Pending checks

Checks that need a person, another computer or a push, collected from every change. Tick an item here when it passes, and also tick the task it names. If one fails, write what happened under it.

Last updated: 2026-12-25.

## Before you start

- **Use a fresh build.** Installers built before `employees-and-access` have no employees or PINs. Take them from the CI run, or build with `npx tauri build`.
- **Create the first manager, and write the recovery code down.** In the app: *Administrar* → *Crear encargado*. From then on the app asks *¿Quién está atendiendo?* every time it opens, and *Administrar* asks for that PIN. It also asks again after 5 minutes without use.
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

*Part of tasks 10.1 and 10.2.* Create a manager and a category first (see "Before you start"). *Administrar* asks for the manager's PIN each time.

- [ ] Choose a folder on the stick with *Elegir carpeta…* and save.
- [ ] Close the app: a backup appears on the stick.
- [ ] Open it, unplug the stick, click *Hacer copia ahora*: an error in Spanish, and the app keeps working.
- [ ] Plug it back in. Create a second category, for example *Bebidas*, and restore the older backup: the app restarts by itself.
- [ ] Choose the manager's name in *¿Quién está atendiendo?*. The notice is only shown to managers.
- [ ] The notice names that backup and offers the *Antes de restaurar* copy. `pedidos.before-restore.db` is in the data folder.
- [ ] *Restaurar la copia más reciente*, and the manager's PIN: the app restarts and both categories are back.
- [ ] *Seguir con estos datos*: the notice goes away, and stays away after reopening and choosing the manager's name.

## 5. Reduced motion

*`app-foundation` tasks 6.7 and 9.1. Not urgent while there are few animations; do it by `order-registration`, which adds the order-screen ones.*

Turn on the setting, then open a dialog in the app: it should appear with no zoom or fade. In the PIN pad, a wrong PIN doesn't shake, and a right one opens *Administrar* at once, without *PIN correcto*.

- [ ] Linux: animations off in the desktop settings (on Hyprland it goes through the desktop portal: `gsettings set org.gnome.desktop.interface enable-animations false`; set it back to `true` afterwards).
- [ ] Windows: Settings → Accessibility → Visual effects → Animation effects off.

## 6. Look and shortcuts

*`visual-theme` tasks 6.2 and 6.4.*

Linux (everything else in this section passed there on 2026-12-25):

- [ ] Turn the mouse wheel while holding Ctrl: the size doesn't change. It couldn't be simulated; the unit test passes.

Windows, in the installed app, on the PC with no internet from section 2:

- [ ] The text is in Inter, not Segoe UI, with the PC never connected. Compare it with the text in Windows' own Settings window: the letters should look different.
- [ ] Set Windows to dark (Settings → Personalisation → Colours): the app stays light.
- [ ] Click the moon in the header: everything turns dark. Close and reopen: still dark. Click the sun to go back.
- [ ] Right-click a heading, a button and an empty area: no menu. Drag across text: nothing is selected.
- [ ] Outside fields, these do nothing: F5, Ctrl+R, Ctrl+Shift+R, Ctrl+F, Ctrl+P, Ctrl+S, Ctrl+U, F3, F7, Ctrl and +, Ctrl and −, Ctrl+0, Ctrl+wheel.
- [ ] In *Días que se guardan*: right-click opens the menu, and Ctrl+A, C, V, X and Z work. (On Linux Ctrl+Z does nothing in any field: the system's web engine doesn't support it.) F5 doesn't lose what was typed.
- [ ] Tab through *Copias de seguridad* and a dialog: every button and field shows the teal ring.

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
- [ ] In a PIN field of the employee form, Windows doesn't offer to save the PIN as a password.
- [ ] *Ajustes*: turn on *Pedir PIN para usar la aplicación* and a lock after 1 minute, and save. After a minute without use the app asks who is working, and then for that person's PIN.
- [ ] With Narrator, the pad says how many digits are typed and whether the PIN was right, and never says the digits.

- [ ] Follow the repair in [`lost-pin.md`](lost-pin.md) once, with test data. On Linux it was checked through the API, not in the screens.

On the development laptop (Linux):

- [ ] Open *Administrar*, suspend the laptop for more than 5 minutes and wake it: the pad is there before anything can be used.
- [ ] In a fresh build of the desktop app, change a price and save it. The packaged window was only used to choose a name and open *Administrar*; saving was checked in the same web engine through the development server.
- [ ] Click the name in the header: the list reads well. Its small text went from 14 to 16px after the last screenshots.

## Decisions to make

Not checks, but found while testing backups:

- [ ] **Undoing a restore offers to undo again.** After an undo, the newest file is the *Antes de restaurar* copy just made, so the notice calls it "más reciente" although its data is older. Suggested: stop offering that copy after an undo (small spec change).
- [ ] **Laptop clock jumping far forward.** The next backup would delete the older history. Decide whether it needs a guard.

Found by the design audit of `visual-theme` (2026-12-25). They were there before it and change behaviour or texts of the backups feature, so they weren't fixed in it:

- [ ] **The "versión más nueva" startup error also says to reopen the app,** which can't fix it.
- [ ] Smaller ones: *Guardar* in «¿Guardar menos días?» could say *Guardar menos días*; *Hacer copia ahora* competes with *Guardar* while editing; *Guardar*, *Seguir con estos datos* and *Restaurando…* could show progress; Copias de seguridad stays blank if its data doesn't load; "servidor interno" is jargon.

Found while finishing `employees-and-access` (2026-12-25):

- [ ] **The PIN pad doesn't fit the smallest window.** It is about 660px tall and the window can be made 600px tall, so its top and *Olvidé mi PIN* would be cut off. It fits at 1366×768. Suggested: a more compact pad in short windows.
- [ ] **A recovery code left on screen stays there** when *Administrar* or the app locks, partly visible behind the pad. Hiding it could lose a code nobody has written down. Decide whether that is acceptable.
- [ ] Optional: run `/design-audit` on the new screens. Only the automatic lint has reviewed them.

## For later changes

Left open on purpose. Each one belongs in the proposal of the change it names.

- [ ] **`first-time-setup`** (not proposed yet; the draft is in [`design.md` §5.1](design.md#51-first-time-setup)): guide the first start.
  - Offer restoring a copy before any data is entered.
  - Ask for the restaurant name and the backup folder.
  - Create the first manager with the form and the recovery-code screen that already exist. Until then nothing asks for it at the start: a new installation opens on the orders, and the notice is only inside *Administrar*.
- [ ] **`order-registration`**:
  - Record the current user on each order.
  - Let a receptionist mark an item sold out. Today that needs a manager's PIN.
  - Keep the half-made order when the app locks.
  - Do the reduced-motion check of section 5.
- [ ] **The rest of *Ajustes***: restaurant name, business day start (from the next business day), duplicate-check window, queue order and ticket texts, each with the change that needs it.

Questions for the restaurant are in [`design.md` §10](design.md#10-open-questions).
