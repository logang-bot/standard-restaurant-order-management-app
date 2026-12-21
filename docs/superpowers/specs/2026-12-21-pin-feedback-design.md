# PIN pad feedback (demo)

**Why:** in the client demo, the manager PIN pad barely reacted. A wrong PIN only shook the dots, and a right PIN jumped to Administrar with no feedback. The recording needs both outcomes to be obvious.

**What:** the whole PIN card shows the result.
- Wrong PIN: the card shakes and its background turns red for about 1.2 s, then fades back over about 0.6 s. «PIN incorrecto» stays until the next key.
- Right PIN: the card's background turns green, the keypad swipes out to the left, and a success view slides into the middle of the card. A green disc pops in, its ring and tick draw themselves, then «PIN correcto / Abriendo Administrar…» fades in. Administrar opens about 2 s later. Keys are ignored during that pause, and a click outside still closes the card, after which nothing opens.
- Every dialog grows out of the control that opened it and shrinks back into it when it closes, like a macOS window from the Dock. With no click to start from (keyboard), it scales up from the centre.

**Approaches considered:**
- **Chosen:** state classes (`pin-bad`, `pin-ok`) on the dialog, coloured with the theme tokens. The shake, the success view's slide-in and pause, and the dialog zoom are Web Animations. Administrar opens on `.finished`, like the ticket printer. The self-test removes `animate`, so everything happens at once there. With reduce-motion, nothing moves, but the colours, the check and the pause stay.
- The first version shook the card with a CSS animation. That replaced the card's CSS opening animation, so the opening animation (which starts at opacity 0) ran again when the red class came off, and the card flashed. Running the shake and the zoom in JS avoids that.
- To close a dialog, it moves out of `#layer` at once (without ids or clicks), so the app and the self-test see it closed, and it stays on screen only for the shrink.
- **Rejected:** a plain 1.8 s timer, because the self-test only runs timers of 1 s or less right away, so its "manage open" check would fail.

**Non-goals:** no change to the real app (`src/`); this is the demo only. No sound.

**Calls left to the builder:** the shake distance (±10 px), the tint strength (14%), the zoom timing (360 ms open, 240 ms close), and both pause lengths (constants `PIN_BAD_MS` and `PIN_OK_MS` in `docs/demo/js/app.js`).
