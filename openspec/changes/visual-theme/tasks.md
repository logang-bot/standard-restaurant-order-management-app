# Tasks

## 1. Theme foundation

- [x] 1.1 Replace the default colours in `src/index.css` with Nítido's (design decisions 1 and 2), fill the `.dark` block with the dark variant's (decision 9), remove the unused chart and sidebar variables, and set `color-scheme` in each; verify with a new Vitest test that reads the file and checks, in both themes, every text/background pair at 4.5:1 or more and the focus ring at 3:1 or more, and that both define the same colours
- [x] 1.2 Set the radius (4 / 8 / 12) and shadow scales explicitly; verify the same test finds the three radius values and that `npm run build` succeeds
- [x] 1.3 Add `@fontsource-variable/inter`, use it as the app's font, and add the scaling root font size; verify after `npm run build` that the font files are in `dist/assets`, that no built CSS contains a `data:font` URL, and that the content security policy in `tauri.conf.json` is unchanged
- [x] 1.4 Add `src/lib/theme.ts` and apply the saved theme in `main.tsx` before rendering (decision 10); verify with tests that light is the default, that dark is saved and read back, and that an unknown value or failing storage gives light

## 2. Shared components

- [x] 2.1 Update `Button`, `Input` and `Label` (16px text, heights, hover colours, solid focus ring on every variant); verify with component tests that the default and destructive buttons use the same ring classes and that no control uses `text-sm`
- [x] 2.2 Update `Dialog` (radius, shadow, backdrop, 16px description, close button ring) and remove the text overrides from `RestoreDialog` and `BackupSettings`; verify the existing dialog tests in `backups.test.tsx` pass

## 3. Existing screens

- [x] 3.0 Add `ThemeToggle` to the header; verify with a test that clicking it switches the theme and changes its label, both ways
- [x] 3.1 Restyle `Header` and `BackupWarning` with the theme's success and warning colours; verify the existing header, connection and reduced-motion tests pass
- [x] 3.2 Restyle `ManageArea`, `BackupsScreen` and `BackupSettings` (selected section, tags, error and success messages, dates and sizes with `tabular-nums`); verify the existing Backups tests pass
- [x] 3.3 Restyle `RestoreNotice`, `RestoringScreen` and `StartupError`; verify their existing tests pass
- [x] 3.4 Add a test that fails when a component uses a Tailwind palette class or a hex colour instead of a theme name; verify it fails with `bg-amber-50` put back in `RestoreNotice` and passes without it
- [x] 3.5 Show the connection in the header only when it is lost; verify with tests that nothing is shown while starting or connected, and that the warning appears when the connection drops or the first one fails, and goes away on reconnecting

## 4. Desktop behaviour

- [x] 4.1 Add `src/lib/desktopBehavior.ts` and call it from `main.tsx`; verify with Vitest tests that right-click is prevented on a heading and allowed in a field, that every blocked shortcut and Ctrl+wheel are prevented, that Ctrl+A, C, V, X and Z are not, and that F5, Ctrl+R and Ctrl+Shift+R are blocked only when reload isn't allowed
- [x] 4.2 Turn off text selection outside fields in `src/index.css`; verify with a test that the rule and its field exception are in the file, each with the `-webkit-` prefix

## 5. Documentation

- [x] 5.1 Reduce `DESIGN.md` to Nítido, light and dark (personality, tokens block, status colours, focus, danger), replace the adoption section with where the values live in the app and how to add a colour, and keep the desktop behaviour that later changes still need (dialog focus, busy state on Registrar); verify a search for "Cálido" and "warm" finds only the note that the demo keeps it as a record
- [x] 5.2 Update `README.md` where it describes the look, the font or keyboard shortcuts, if it does; verify by reading it against the running app

## 6. Integration check

- [x] 6.1 Run the app on Linux and take screenshots at 1366×768, 1920×1080 and 800×600 of the order view, Copias de seguridad, both dialogs, the backup warning, the restored-data notice and the startup error, in the light and dark themes; verify the font is Inter, the text is 16px at 1366 and 18px at 1920, nothing is cut off, and Tab shows the ring on every control
- [ ] 6.2 In a release build on Linux, verify right-click, text selection, F5, Ctrl+R, Ctrl+F, Ctrl+P, Ctrl+S, Ctrl+U, Ctrl+plus and Ctrl+wheel do nothing outside fields, that a field keeps its menu and editing shortcuts, and that the dark theme is still on after closing and reopening
- [x] 6.3 Run the design audit on `src/` against the updated `DESIGN.md`; verify every finding is fixed or listed with the reason it was left
- [x] 6.4 Add the same look and shortcut checks for Windows to `docs/pending-checks.md`; verify the list names each shortcut from 6.2 and the font check without internet, and the theme switch
- [x] 6.5 Run `npm test`, `npm run lint` and `openspec validate visual-theme --strict`; verify all pass

## Workflow follow-up

- `menu-catalog`: add the category colours from `DESIGN.md`, and build its screens with these components.
- `order-registration`: add the tile, order bar and toast colours, and give Ctrl+F or type-to-find its own meaning if wanted.
- Archive this change after the integration checks pass. The Windows checks can stay in `docs/pending-checks.md`.
