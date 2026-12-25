# Pending checks

Checks that need a person, another computer or a push, collected from every change. Tick an item here when it passes, and also tick the task it names. If one fails, write what happened under it.

Last updated: 2026-12-25.

## Before you start

- **Use a fresh build.** Installers built before 2026-12-25's last text-size change are slightly out of date. Take them from the CI run, or build with `npx tauri build`.
- **Add some fake data for the restore checks.** Until `menu-catalog` exists every database counts as empty, so the app never offers *Restaurar la copia más reciente*. With the app open, run this on its database (paths in the README, "Where data lives"):

  ```sh
  sqlite3 <data folder>/pedidos.db "CREATE TABLE scratch (n); INSERT INTO scratch VALUES (1);"
  ```

  On the offline Windows PC, bring `sqlite3.exe` on a USB stick. Use a test computer: the extra table stays in that database and its backups.

## 1. CI (needs a push)

*`persistence-and-backups` tasks 9.1 and 10.3*

- [ ] The run is green on Linux and Windows.
- [ ] Its artifacts include the `.exe` (Windows), and the `.deb` and AppImage (Linux).

## 2. Windows PC with no internet

*`persistence-and-backups` task 10.2; also closes `app-foundation` task 9.2. The most important one: neither the Windows installer nor the restart after a restore has ever been run.*

Install and start:

- [ ] The installer works offline and without administrator rights.
- [ ] The header shows *Conectado*.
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

*Part of tasks 10.1 and 10.2. Add the fake data first.*

- [ ] Choose a folder on the stick with *Elegir carpeta…* and save.
- [ ] Close the app: a backup appears on the stick.
- [ ] Open it, unplug the stick, click *Hacer copia ahora*: an error in Spanish, and the app keeps working.
- [ ] Plug it back in. Add another row (`INSERT INTO scratch VALUES (2);`) and restore the older backup: the app restarts by itself.
- [ ] The notice names that backup and offers the *Antes de restaurar* copy. `pedidos.before-restore.db` is in the data folder.
- [ ] *Restaurar la copia más reciente*: the app restarts and both rows are back.
- [ ] *Seguir con estos datos*: the notice goes away, and stays away after reopening.

## 5. Reduced motion

*`app-foundation` tasks 6.7 and 9.1. Not urgent while there are few animations; do it by `order-registration`, which adds the order-screen ones.*

Turn on the setting, then open a dialog in the app: it should appear with no zoom or fade.

- [ ] Linux: animations off in the desktop settings (on Hyprland it goes through the desktop portal: `gsettings set org.gnome.desktop.interface enable-animations false`; set it back to `true` afterwards).
- [ ] Windows: Settings → Accessibility → Visual effects → Animation effects off.

## Decisions to make

Not checks, but found while testing backups:

- [ ] **Undoing a restore offers to undo again.** After an undo, the newest file is the *Antes de restaurar* copy just made, so the notice calls it "más reciente" although its data is older. Suggested: stop offering that copy after an undo (small spec change).
- [ ] **Laptop clock jumping far forward.** The next backup would delete the older history. Decide whether it needs a guard.

Questions for the restaurant are in [`design.md` §10](design.md#10-open-questions).
