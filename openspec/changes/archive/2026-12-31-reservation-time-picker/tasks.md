# Tasks

## 1. Which times there are

- [x] 1.1 Write `timesIn` in `lib/reservationHours.ts` as in design §2 and §3; verify with Vitest: the usual hours, a start between two half hours, an end that isn't included, a dinner until 02:00 in its order, and a shift that is off

## 2. The list

- [x] 2.1 Update DESIGN.md, **Form of a reservation**, with the list of times; verify that it doesn't contradict the delta
- [x] 2.2 Write `TimePicker` as in design §4, with its texts in `strings/es.ts`; verify with React Testing Library tests: the groups and their times, the chosen one, the mouse, each arrow and its limits, Enter, Esc, where the focus starts and goes back to, and disabled without times
- [x] 2.3 Use it in `WhenFields`; verify with React Testing Library tests of the form: a chosen time is read back, suggests a table, takes the error away and is the one sent, a day with its own hours, a closed day, the one of a reservation that is changed, and every test of typing as it was
- [x] 2.4 Ask for the field by its exact name in `scripts/demo/walkthrough.mjs`; verify that the walkthrough of the reservations runs to its end (it did, in headless Chromium: this laptop has no Microsoft Edge)
- [x] 2.5 Update docs/design.md §5.7 and §11; verify that they match the delta

## 3. Integration check

- [x] 3.1 Run `npm test`, `npm run lint` and `openspec validate reservation-time-picker --strict`; verify that all pass
- [x] 3.2 In off-screen WebKitGTK with throwaway data, at 1366×768, 1024×768 and 800×600, in light and dark, also with a dinner until 02:00, open the list and choose with the mouse and with only the keyboard; verify that nothing is cut and that the focus goes where the delta says
- [x] 3.3 Update docs/pending-checks.md with the checks for Windows, a touch screen and a screen reader; verify that every task left open here is in it

## Workflow follow-up

- Archive the change, which brings its delta into the specs, and commit when asked.
