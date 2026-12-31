# Design

## Context

See proposal.md for the motivation. What shapes the approach, on 2026-12-31:

- **The time is a text field** that `parseTime` and `parseTyping` understand (`src/lib/timeOfDay.ts`). The form reads back what they understood.
- **The calendar isn't the system's.** `DayPicker` is a Radix popover with its own grid. It opens beside its button, because the form is in the middle of a window that can be 600 high.
- **The form already has the hours of the chosen day,** and `includesTime` says whether a time is within a shift, also after midnight.

## Goals / Non-Goals

**Goals:**
- The same look, keys and focus as the calendar next to it.
- One way for a time to get into the form, typed or chosen.

**Non-Goals:**
- One picker for every time in the app. The only other ones are the hours themselves.

## Decisions

### 1. A list of our own, and not `<input type="time">`

It was tried again before deciding, in WebKitGTK 2.54:

- **On Linux it has no picker.** It is only a field to type in, so nothing would be gained.
- **It showed 20:30 as *08:30 PM*.** It follows the system, and es-BO is a 12-hour locale. The whole app says 20:00.
- **It offers any time of the day.** The form knows which ones are valid.
- *Alternative:* replace the field with the list, as the day has only a button. 20:15 couldn't be written, and typing *20* is still the quickest for whoever has the hands on the keyboard.
- *Alternative:* the times as pills in the form itself, like the tables. Twenty more buttons, always in view, push the tables out of a window of 768.

### 2. Every half hour

The user agreed to it with the plan. It is what people say on the phone, and all of it fits in five rows. Every quarter would be forty buttons. `timesIn` and the two columns of the list are what would change.

They are the hours and half hours of the clock, and not steps from the start of the shift: a lunch that starts at 11:15 offers 11:30 and not 11:45.

### 3. `timesIn`

The half hours of a whole day, filtered with `includesTime` and sorted with `minuteOf`. A shift that is off, an end that isn't included and a dinner after midnight are already solved there.

### 4. `TimePicker`

- **The two shifts are side by side,** each with two columns: the hour and its half. A row is an hour. A shift that starts at half past leaves the first place empty, so that the columns keep their meaning.
- **One stop for Tab,** like the days of the calendar. Left and right go to the time before and after, and up and down two away, which is an hour. At the end of lunch they go on to dinner.
- **`PickerPopover` is what both pickers open in,** taken out of `DayPicker`: where it opens, its look, and the focus, which it takes when the popover asks for it and not before, because the dialog would take it back.
- **In a window about 1024 wide or less it opens over the field.** There is no room at the side of the dialog. The chosen time is marked in the list, and what is read back is below it, so nothing is lost.
- **The clock is inside the field,** as the ✕ of `SearchField`. It is a stop of its own for Tab, after the field.
- **A long dinner scrolls** inside the height that the window has.
- **Choosing sends the same `typed` action** as the field. The reducer of the form doesn't know about the list.

## Risks / Trade-offs

- **One more Tab between the time and the people** for whoever only uses the keyboard → The list has to be reachable without a mouse, and the calendar has the same.
- **A time that has passed today is in the list** → It can be saved, and the form already says that it has passed.
- **Windows can't be tried here** → docs/pending-checks.md.
