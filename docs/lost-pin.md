# Lost PIN and recovery code

What to do when someone can't get into the app or into *Administrar*. Start at the top: only the last case needs someone technical.

| What happened | What to do |
|---|---|
| Someone in *Recepción* forgot their PIN | An *Encargado* opens *Administrar* → *Empleados* → *Editar* and sets a new one. |
| An *Encargado* forgot theirs, and another one can get in | The same. |
| No *Encargado* can get in, but you have the recovery code | *Administrar* → *Olvidé mi PIN*. Enter the code and a new PIN. The app shows a **new code**: write it down, the old one no longer works. |
| You lost the code, but an *Encargado* can get in | *Ajustes* → *Generar un código nuevo*. |
| No *Encargado* can get in, and the code is lost | [The repair below](#repair-no-pin-and-no-code). |

After restoring a backup, the PINs and the code are the ones from that backup's date.

## Repair: no PIN and no code

The app has no way in, on purpose: any shortcut would also work for whoever is at the counter. No data is lost, but it takes someone with access to the laptop's files and the `sqlite3` program ([sqlite.org/download.html](https://sqlite.org/download.html), the command-line tools; on Debian or Ubuntu, `sudo apt install sqlite3`).

It works by leaving the app without an active *Encargado*. The app then opens in the setup, as on the first day, and asks for a new one.

1. **Close the app.**
2. **Copy the whole data folder** somewhere safe. If anything goes wrong, close the app and put it back.
   - Linux: `~/.local/share/bo.restaurante.pedidos/`
   - Windows: `%APPDATA%\bo.restaurante.pedidos\`
3. **Deactivate every *Encargado*.** In a terminal, inside the data folder:

   ```sh
   sqlite3 pedidos.db "UPDATE employees SET active = 0 WHERE role = 'manager';"
   ```

4. **Open the app.** Instead of the orders it shows *Cree al encargado*. If it asks for the restaurant's name or the backup folder first, answer that; the folder can wait with *Elegir más tarde*.
5. **Create the new *Encargado*.** Use a name different from the old one's, type a new PIN twice, and click *Crear encargado*.
6. **Write the new recovery code down** and click *Ya lo anoté*. It's shown only once. *Administrar* is then open.
7. **Bring the old *Encargado* back,** if they still work there: *Empleados* → *Editar*, turn on *Activo* and set a new PIN, in the same save.
8. **Delete the copy from step 2** once everything works. It holds all the restaurant's data.

Between steps 3 and 5 nobody can take orders, and anyone could make themselves the *Encargado*, so do them in one go.

## Avoiding it

- Have **two *Encargados***, with PINs that different people know.
- Keep the recovery code on paper, **away from the laptop**, with its date.
- Give the laptop its own password. The PINs protect the app's screens, not its files: anyone who can open the files can do this repair too.
