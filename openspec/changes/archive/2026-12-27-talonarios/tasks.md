# Tasks

## 1. The ticket and its layout in the backend (`tickets`, `localization`)

- [x] 1.1 Write `tickets/format.rs` and `tickets/labels.rs` as in design §3 and §4; verify with Rust tests: the amounts of `src/lib/money.test.ts`; a date at 00:30, 03:59 and 04:00; every Spanish letter and sign kept; `€`, `«»` and typographic quotes kept; *ł* and a decomposed accent; an emoji made of several characters as one `?`
- [x] 1.2 Write `Ticket` and `layout` as in design §1 and §2; verify with Rust tests, at 48 and 32 columns: the whole ticket of design §2 line by line; no line longer than the paper; a dish of 60 characters; a word of 40; the largest amount with 99 of a dish; a note of 80 characters; 50 dishes; a header of 5 lines, one of them empty; and no name, no header and no footer, without a rule or a blank line in their place
- [x] 1.3 Build the ticket of an order from the database; verify with Rust tests: an edited order; a dish renamed, repriced and with a short name; to take away and for here; cancelled with a reason; undone; an author renamed later; an order of a previous business day; and an unknown order
- [x] 1.4 Update docs/design.md §4 (short name) and §5.6 (the layout with *Para llevar* and *ANULADO*, 48 and 32 columns, characters); verify that it doesn't contradict the `tickets` delta

## 2. Settings and routes for the ticket (`restaurant-settings`, `tickets`)

- [x] 2.1 Write `tickets/settings.rs` as in design §9; verify with Rust tests: empty and 80 mm when missing or unreadable, 200 and 201 characters, 5 and 6 lines, spaces and line ends around the text, `\r\n`, and an emptied text
- [x] 2.2 Add `ticket` to `GET` and `PUT /api/restaurant`; verify with Rust HTTP tests: the name saved without touching the ticket and the other way round, both together, neither, `null`, 76 mm and a missing width refused with `bad_request`, `manage_locked` without access, saved without a PIN in the PIN-free mode, one `restaurant.changed` per saved change and none for a refusal, and a restore that brings back the settings of the backup
- [x] 2.3 Add `GET /api/orders/{id}/ticket`; verify with Rust HTTP tests: its body, without a current user, `order_not_found`, the new width after changing it, and that reading it adds nothing to the history

## 3. The PDF and the history (`tickets`, `orders`, `access-control`)

- [x] 3.1 Add `pdf-writer` and write `tickets/pdf.rs` as in design §6; verify with Rust tests: the text of the file is the lines of the ticket, with accents, `€`, parentheses and `\`; the lines in bold; pages of 80 and 58 mm; and one page with 50 dishes and their notes
- [x] 3.2 Write `tickets/file.rs` as in design §7; verify with Rust tests: a new file, one that is replaced, a name without `.pdf`, one with another ending, that name taken, a folder that doesn't exist, one without permission to write, an empty and a relative path, and no `.partial` left after any of them
- [x] 3.3 Add the `pdf_saved` event and skip it as in design §8; verify with Rust tests: who and when, twice; the same status, version and `finishedAt` afterwards; a move undone after a PDF within its 30 seconds; the same undo repeated after a PDF; and a registration undone after a PDF
- [x] 3.4 Add `POST /api/orders/{id}/ticket/pdf` and the error code with its Spanish text; verify with Rust HTTP tests: 201 with the name of the file, `session_required` without a file or an event, `order_not_found`, `bad_request`, `ticket_pdf_failed` without an event, and no `orders.changed`
- [x] 3.5 Update docs/design.md §4 (**Status change**) and §5.6 (the name of the file, and that a PDF doesn't count as a change of the order); verify that it matches the `orders` delta

## 4. A day's numbers in the backend (`tickets`)

- [x] 4.1 Write `orders::of_day` and `tickets/control.rs` as in design §10; verify with Rust tests: by number with undone and cancelled ones, an order at 00:30 in its business day only, no orders, no gaps, one missing, several together, the first one missing, and a number of 9999
- [x] 4.2 Add `GET /api/tickets`; verify with Rust HTTP tests: without a day at 02:00 and at 04:00, a past day, a later one without orders, `2026-02-30` and `ayer` refused with `bad_request`, and that it needs neither a current user nor manager access

## 5. The ticket dialog and the cards (`tickets`, `order-queue`)

- [x] 5.1 Write `lib/tickets.ts` and `TicketPaper`, with the colours of the paper in `index.css` and `theme.test.ts`; verify with Vitest and React Testing Library tests: the lines with their spaces and bold, the rules hidden from screen readers, loaded again on each event of design §11, and a late answer dropped
- [x] 5.2 Write `TicketDialog` without the PDF; verify with React Testing Library tests: the title of an order of today and of another day, the status and the paper width, no restaurant name, a failure with *Reintentar*, an order cancelled meanwhile, *Cerrar* and Esc, and no button to print
- [x] 5.3 Add *Generar PDF* and `dialog:allow-save`; verify with React Testing Library tests with a stubbed `save`: the suggested name, saved with the name of the answer, cancelled, a double click, each failure said in the dialog and tried again, no current user without asking for a place, a session that ended meanwhile, and no button in a browser
- [x] 5.4 Move `MoreMenu` to its own file and put it on every card, as in design §12; verify with React Testing Library tests: both entries on an active order, only *Ver ticket* on a delivered, a cancelled and an undone one, under *Terminados* and in a search, disabled while its order is being edited, with the keyboard, and where the focus goes
- [x] 5.5 Add the sentence about the ticket to the cancel dialog, and take the ticket out of the hint of *Nombre corto*; verify with the existing tests of both forms
- [x] 5.6 Update DESIGN.md (the ticket without a stamp and with its two widths, the colours of the paper, the **⋯** of finished cards); verify that it matches what `index.css` and the cards have

## 6. *Talonarios* (`tickets`, `app-shell`)

- [x] 6.1 Write `lib/calendar.ts`; verify with Vitest: months that start on Monday and on Sunday, February of a leap year, the day before 1 January, the day after 31 December, and the same result in another time zone
- [x] 6.2 Write `DayPicker` as in design §13; verify with React Testing Library tests: the months and days in Spanish with Monday first, a day picked with the mouse and with the keyboard, the month before and after, later days disabled, Esc, and where the focus goes
- [x] 6.3 Write `TicketsScreen` and its section in *Administrar*; verify with React Testing Library tests: the rows and counts of the spec's example, no orders, no gaps, one gap and several, a failure with *Reintentar*, *Día anterior*, *Día siguiente* and *Hoy*, the heading and the rows always of the same day, an order cancelled in another window, a new business day with and without a chosen day, the day kept while switching sections, and a ticket opened from a row and closed
- [x] 6.4 Update docs/design.md §5.6 (the reason in the list, and what the gap check can and can't see) and DESIGN.md (the calendar); verify that neither contradicts the `tickets` delta

## 7. *Ajustes → Ticket* (`restaurant-settings`)

- [x] 7.1 Write `TicketSettings` as in design §14; verify with React Testing Library tests: the saved values shown, saved with one request, the limits with the error at the field, an unsaved restaurant name that stays, a failed save that keeps what was typed, locked access asking for the PIN, and a change in another window with and without something half-typed
- [x] 7.2 Update docs/design.md §4 (**Settings**) and §5.5 with the limits and the defaults; verify that they match the `restaurant-settings` delta

## 8. Integration check

- [x] 8.1 Run `npm test`, `npm run lint` and `openspec validate talonarios --strict`; verify that all pass
- [x] 8.2 Run the packaged app on Linux with a test data folder at 1366×768 and 800×600, in light and dark: see tickets from an active, a finished and a found order, and from *Talonarios*; change the texts and the width; pick a day in the calendar; verify that each does what its spec says, that the buttons of the dialog stay in view with an order of 20 dishes, and that nothing scrolls sideways
- [x] 8.3 In the same run, save a PDF with the system's dialog, replace it, type a name without `.pdf`, cancel, and save into a folder without permission; read the files with `pdftotext -layout` and `pdfinfo`; verify that the text is the one of the dialog, that the pages are 80 and 58 mm wide, and that no `.partial` is left
- [x] 8.4 Remove one order from a copy of the test database, open it, and verify that *Talonarios* says which number is missing
- [x] 8.5 Update docs/pending-checks.md: close the point of the restaurant's name, leave only the business day start in the one about the rest of *Ajustes*, and add the hand checks for Windows (its save dialog, a PDF that is open in another program, the ticket's font, the calendar), for a PDF opened in Edge and on a phone, for a USB stick removed before saving, and for a screen reader; verify that nothing skipped in this change is missing from it

## Workflow follow-up

- Review the change, for example with `/code-review` and `/design-audit`, and commit when asked.
- Show the ticket to the restaurant with its own name and texts, and ask the questions in docs/design.md §10.1.
- Archive the change once it is accepted, which adds `tickets` to the main specs.
- Next in docs/design.md §11: the design project, and then `reservations`.
