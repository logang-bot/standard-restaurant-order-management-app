# PIN pad feedback (demo)

**Why:** in the client demo, the manager PIN pad barely reacted. A wrong PIN only shook the dots, and a right PIN jumped to Administrar with no feedback. The recording needs both outcomes to be obvious.

**What:** the whole PIN card shows the result.
- Wrong PIN: the card shakes and glows red (ring plus soft background) for about 1.2 s. «PIN incorrecto» stays until the next key.
- Right PIN: the card glows green, the lock becomes a check that pops in, the dots and the message («PIN correcto. Abriendo Administrar…») turn green, and Administrar opens about 1.8 s later. Keys are ignored during that pause. Cancel or a click outside still closes the pad, and then nothing opens.

**Approaches considered:**
- **Chosen:** state classes (`pin-bad`, `pin-ok`) on the dialog, coloured with the theme tokens. The success pause is a Web Animation, and Administrar opens on `.finished`, like the ticket printer. The self-test removes `animate`, so it opens right away there. With reduce-motion, a timer keeps the same pause without motion.
- **Rejected:** a plain 1.8 s timer, because the self-test only runs timers of 1 s or less right away, so its "manage open" check would fail.

**Non-goals:** no change to the real app (`src/`); this is the demo only. No sound.

**Calls left to the builder:** the shake distance (±8 px), the ring and tint strength, and both pause lengths (constants `PIN_BAD_MS` and `PIN_OK_MS` in `docs/demo/js/app.js`).
