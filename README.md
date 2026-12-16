# Minitaur Grid

A pattern grid for the Moog Minitaur, in the browser, with its panel as an editor and a library of presets and patterns. It's unofficial and not affiliated with Moog Music.

- **Editor**: the Minitaur's panel, laid out like the Moog Minitaur Editor's Extended view, with every setting the Minitaur takes over MIDI, the ones only MIDI reaches marked in amber. Knobs are sent in 14 bits, and the panel follows the knobs turned on the synth.
- **Patches**: the Minitaur's 128 preset locations. Read all 128 and Back up all 128 ask the Minitaur for its presets, and Write stores a library sound in one.
- **Grid**: a key-locked note grid with 16 patterns, Generate, chains, sub-steps, knob movements for the Minitaur's controllers, and MIDI file import and export. It plays together with the other grids and Song Grid when they're open in the same browser.

Presets are the 381-byte SysEx messages the Moog editor saves as .syx files, so its factory presets and banks can be imported into the library. They aren't included here.

## Requirements

A current Chrome or Edge on a computer, for Web MIDI.

## Running it

It's a static page with no build step. Serve the folder and open it:

```bash
python3 -m http.server 8778
```

## Tests

```bash
node --test "test/*.test.js"
```
