"use strict";
/* The Minitaur's sound settings, as the Moog Minitaur Editor lists them: each one's MIDI
   controller (and fine controller, for 14-bit control), where it's kept in a preset (at),
   and its range. Knobs are kept as 0 to 16383, the fine controller's full range, except
   the few that only have one 7-bit controller, kept as 0 to 127 (seven). Switches and
   selectors are kept as the number of their choice, from 0, and sent as a controller value
   in the middle of that choice's range, so it's read the same whatever the firmware.

   The sections follow the editor's Extended layout, which is the Minitaur's front panel
   with the settings only MIDI reaches ("under the hood") beside them. */
const MinitaurParams = (() => {
  const knob = (id, name, cc, at, fallback, help, extra = {}) => ({ id, name, cc, lsb: cc + 32, at, default: fallback, help, type: "level", ...extra });
  const centre = (id, name, cc, at, help, extra = {}) => knob(id, name, cc, at, 8192, help, { type: "bipolar", ...extra });
  const seven = (id, name, cc, at, fallback, help, extra = {}) => ({ id, name, cc, at, default: fallback, help, type: "level", seven: true, ...extra });
  const choice = (id, name, cc, at, options, fallback, help, extra = {}) => ({ id, name, cc, at, options, default: fallback, help, type: "select", ...extra });
  const offOn = ["Off", "On"];

  // The LFO clock divider's choices, slowest first, and the lowest controller value of each,
  // from the Minitaur manual's table for CC 86.
  const DIVIDER = ["4 bars", "3 bars", "2 bars", "1 bar + 1/2", "1 bar", "1/2 D", "1 T", "1/2", "1/4 D", "1/2 T", "1/4",
    "1/8 D", "1/4 T", "1/8", "1/16 D", "1/8 T", "1/16", "1/16 T", "1/32", "1/32 T", "1/64 T"];
  const DIVIDER_FROM = [0, 7, 13, 19, 25, 31, 37, 43, 49, 55, 61, 68, 74, 80, 86, 92, 98, 104, 110, 116, 122];

  const SECTIONS = [
    {
      id: "osc",
      name: "Oscillators",
      params: [
        choice("osc1.wave", "VCO 1 wave", 70, 28, ["Saw", "Square"], 0, "VCO 1's waveform: sawtooth, or square with the light on."),
        choice("osc2.wave", "VCO 2 wave", 71, 29, ["Saw", "Square"], 0, "VCO 2's waveform."),
        centre("osc2.freq", "VCO 2 freq", 17, 30, "VCO 2's pitch against VCO 1, up to an octave either way. The middle is unison."),
        centre("osc2.beat", "VCO 2 beat", 18, 31, "A fixed offset for VCO 2 of up to 3.5 Hz either way, for slow beating.", { hood: true }),
        choice("osc.sync", "Hard sync", 80, 32, offOn, 0, "Restarts VCO 2's wave with VCO 1's, for sync sounds.", { hood: true }),
        choice("osc.noteSync", "Note sync", 81, 33, offOn, 0, "Starts both oscillators together on each note.", { hood: true }),
      ],
    },
    {
      id: "mod",
      name: "Modulation",
      params: [
        knob("lfo.rate", "LFO rate", 3, 44, 0, "How fast the LFO moves."),
        choice("lfo.shape", "LFO shape", 85, 43, ["Triangle", "Square", "Saw", "Ramp", "Sample & hold", "Filter EG"], 0, "The LFO's shape, or the filter envelope as the source.", { hood: true }),
        knob("lfo.vco", "VCO LFO amt", 13, 52, 0, "How much the LFO moves the pitch, for vibrato."),
        knob("lfo.vcf", "VCF LFO amt", 12, 51, 0, "How much the LFO moves the filter cutoff."),
        choice("lfo.vco2Only", "VCO 2 only", 112, 81, offOn, 0, "The LFO moves only VCO 2's pitch. Try it with hard sync.", { hood: true }),
        choice("lfo.keyTrigger", "Key trigger", 82, 47, offOn, 1, "Restarts the LFO on each note.", { hood: true }),
        choice("lfo.midiSync", "MIDI sync", 87, 46, offOn, 1, "Times the LFO to the tempo, with the clock divider. The page sends clock while it plays.", { hood: true }),
        choice("lfo.divider", "Clock divider", 86, 45, DIVIDER, 9, "How long one LFO cycle takes when it follows MIDI clock.", { hood: true, values: DIVIDER_FROM }),
      ],
    },
    {
      id: "mix",
      name: "Mix",
      params: [
        knob("mix.vco1", "VCO 1 lvl", 15, 26, 8192, "VCO 1's level. Past about two o'clock it starts to drive the filter."),
        knob("mix.vco2", "VCO 2 lvl", 16, 27, 0, "VCO 2's level."),
        knob("mix.ext", "Ext input", 27, 76, 8192, "The level of the external audio input.", { hood: true }),
      ],
    },
    {
      id: "filter",
      name: "Filter",
      params: [
        knob("filter.cutoff", "Cutoff", 19, 34, 16383, "The cutoff of the 24 dB ladder filter, 20 Hz to 20 kHz."),
        knob("filter.res", "Res", 21, 35, 0, "Resonance, or emphasis, at the cutoff."),
        knob("filter.eg", "EG amount", 22, 36, 8192, "How far the filter envelope moves the cutoff. The middle is none; below it closes the filter.", { type: "bipolar", lsb: 54 }),
        knob("filter.kb", "KB tracking", 20, 37, 4096, "How much higher notes open the filter.", { hood: true, lsb: 52 }),
        seven("filter.vel", "Vel sens", 89, 38, 64, "How much playing harder deepens the filter envelope."),
      ],
    },
    {
      id: "envelopes",
      name: "Envelopes",
      params: [
        knob("vcf.attack", "Filter attack", 23, 22, 0, "How long the filter envelope takes to reach its peak."),
        knob("vcf.decay", "Filter decay", 24, 23, 0, "How long it takes to fall to the sustain level. With linked decay and release, also the release."),
        knob("vcf.sustain", "Filter sustain", 25, 24, 0, "The filter envelope's level while a note is held."),
        knob("vcf.release", "Filter release", 26, 25, 0, "The filter envelope's release, when the Minitaur's Env Release Mode is set to independent.", { hood: true }),
        knob("vca.attack", "Amp attack", 28, 18, 0, "How long notes take to reach full volume."),
        knob("vca.decay", "Amp decay", 29, 19, 0, "How long they take to fall to the sustain level."),
        knob("vca.sustain", "Amp sustain", 30, 20, 16383, "The volume while a note is held."),
        knob("vca.release", "Amp release", 31, 21, 0, "The volume envelope's release, when the Env Release Mode is independent.", { hood: true }),
        choice("env.release", "Release", 72, 41, offOn, 1, "Turns the release stage on. Off, notes stop as soon as they end."),
        choice("env.trigger", "EG trigger", 73, 40, ["Legato on", "Legato off", "EG reset"], 0, "Legato on doesn't restart the envelopes for overlapping notes; Legato off restarts them on each note; EG reset loops them.", { hood: true }),
        seven("vcf.delay", "Filter delay", 103, 79, 0, "A wait before the filter envelope starts."),
        seven("vcf.hold", "Filter hold", 105, 80, 0, "How long the filter envelope stays at its peak before decaying."),
        seven("vca.delay", "Amp delay", 104, 77, 0, "A wait before the volume envelope starts."),
        seven("vca.hold", "Amp hold", 106, 78, 0, "How long the volume stays at its peak before decaying."),
      ],
    },
    {
      id: "glide",
      name: "Glide",
      params: [
        choice("glide.on", "Glide", 65, 55, offOn, 0, "Turns glide, or portamento, on."),
        knob("glide.rate", "Glide rate", 5, 57, 0, "How long notes take to slide into each other."),
        choice("glide.type", "Glide type", 92, 58, ["LCR", "LCT", "EXP"], 0, "Linear constant rate, linear constant time, or exponential, like the Taurus.", { hood: true }),
        choice("glide.legato", "Legato", 83, 56, offOn, 0, "Glides only between notes that overlap.", { hood: true }),
      ],
    },
    {
      id: "bend",
      name: "Pitch bend",
      params: [
        choice("bend.down", "Down range", 108, 54, ["Off", "2", "3", "4", "5", "7", "12", "24"], 2, "How far the pitch wheel bends down, in semitones.", { hood: true }),
        choice("bend.up", "Up range", 107, 53, ["Off", "2", "3", "4", "5", "7", "12", "24"], 2, "How far it bends up, in semitones.", { hood: true }),
      ],
    },
    {
      id: "keys",
      name: "KB response",
      params: [
        choice("key.priority", "Key priority", 91, 42, ["Low note", "High note", "Last note"], 2, "Which note plays when several are held.", { hood: true }),
      ],
    },
    {
      id: "vca",
      name: "VCA",
      params: [
        seven("vca.vel", "Vel sens", 90, 39, 64, "How much playing harder makes notes louder.", { hood: true }),
        knob("vca.volume", "Volume", 7, 75, 16383, "The preset's volume."),
        knob("mod.wheel", "Mod wheel", 1, 82, 16383, "The mod wheel, which scales both LFO amounts.", { hood: true }),
      ],
    },
  ];

  /* The Minitaur's global settings, which apply whatever preset is playing. sysex is the
     number the Moog editor sets each by, at its place in the reply to a request for them
     (see sounds.js), and each is set to the position of a choice. The poly chain and SysEx
     ID settings are left to the Moog editor: the first can make the Minitaur ignore notes,
     the second changes how it's addressed. */
  const channels = Array.from({ length: 16 }, (_, index) => String(index + 1));
  const GLOBALS = [
    { id: "releaseMode", name: "Env release mode", sysex: 0, at: 2, options: ["Linked decay/release", "Independent decay/release"], default: 0,
      help: "Linked: each decay knob sets its release too. Independent: the release knobs on the Editor tab set them." },
    { id: "keyPriority", name: "Key priority", sysex: 4, at: 7, options: ["Low note", "High note", "Last note", "Per preset"], default: 3,
      help: "Which note plays when several are held. Per preset uses the Key priority on the Editor tab." },
    { id: "knobMode", name: "Knob mode", sysex: 1, at: 3, options: ["Snap", "Pass-through", "Relative"], default: 2,
      help: "What a knob on the Minitaur does when it doesn't match the sound: jump to where it is, wait until it passes the value, or move from the value." },
    { id: "loadVolume", name: "Load preset volume", sysex: 17, at: 11, options: offOn, default: 0, help: "Whether choosing a preset sets the volume saved with it." },
    { id: "loadModWheel", name: "Load preset mod wheel", sysex: 16, at: 26, options: offOn, default: 0, help: "Whether choosing a preset sets the mod wheel amount saved with it." },
    { id: "channelIn", name: "MIDI channel in", sysex: 2, at: 5, options: channels, default: 0,
      help: "The channel the Minitaur plays on. Changing it changes the grid's Channel to match." },
    { id: "channelOut", name: "MIDI channel out", sysex: 3, at: 6, options: channels, default: 0, help: "The channel the Minitaur sends its knobs on." },
    { id: "triplets", name: "Triplets enable", sysex: 9, at: 16, options: offOn, default: 0, help: "Lets the LFO clock divider choose triplet values." },
    { id: "programSend", name: "Program change send", sysex: 10, at: 17, options: offOn, default: 1, help: "Whether the Minitaur sends a program change when you choose a preset on it." },
    { id: "programReceive", name: "Program change receive", sysex: 20, at: 10, options: offOn, default: 1,
      help: "Whether the Minitaur changes preset when it's sent a program change, as the Patches tab does." },
    { id: "fourteenBit", name: "14-bit MIDI out", sysex: 11, at: 18, options: offOn, default: 0, help: "Whether the Minitaur sends its knobs with 14-bit detail. The panel follows either." },
    { id: "echoDin", name: "Echo DIN > USB", sysex: 15, at: 22, options: offOn, default: 0, help: "Whether MIDI arriving at the DIN input is passed on to the computer over USB." },
    { id: "transpose", name: "MIDI note transpose", sysex: 18, at: 8, options: Array.from({ length: 49 }, (_, index) => (index > 24 ? `+${index - 24}` : String(index - 24))), default: 24,
      help: "Moves the notes it's sent up or down, in semitones." },
    { id: "ccFilter", name: "MIDI CC filter", sysex: 19, at: 9, options: offOn, default: 0,
      help: "On: the Minitaur ignores controllers, so the Editor tab, Hear and knob lanes don't change its sound." },
  ];

  const ALL = SECTIONS.flatMap((section) => section.params);
  const BY_ID = new Map(ALL.map((param) => [param.id, param]));
  const BY_CC = new Map(ALL.map((param) => [param.cc, param]));
  const BY_LSB = new Map(ALL.filter((param) => param.lsb !== undefined).map((param) => [param.lsb, param]));
  const isSlider = (param) => param.type === "level" || param.type === "bipolar";
  const top = (param) => (param.type === "select" ? param.options.length - 1 : param.seven ? 127 : 16383);

  const clamp = (param, value) => Math.max(0, Math.min(top(param), Math.round(Number(value) || 0)));

  // The controller value for a choice: its own from the manual where it has one, else the
  // middle of its share of 0 to 127.
  function choiceValue(param, index) {
    if (param.values) {
      const end = index + 1 < param.values.length ? param.values[index + 1] - 1 : 127;
      return Math.floor((param.values[index] + end) / 2);
    }
    return Math.min(127, Math.floor(((index + 0.5) * 128) / param.options.length));
  }

  // A controller value read back as the choice it falls in.
  function choiceOf(param, value) {
    if (param.values) {
      let found = 0;
      param.values.forEach((from, index) => { if (value >= from) found = index; });
      return found;
    }
    return Math.max(0, Math.min(param.options.length - 1, Math.floor((value * param.options.length) / 128)));
  }

  /* The MIDI messages that set a setting, on channel, as [status, cc, value] lists: for a
     knob the controller and then its fine controller, so the Minitaur takes all 14 bits. */
  function messages(param, value, channel = 0) {
    const status = 0xB0 | channel;
    const kept = clamp(param, value);
    if (param.type === "select") return [[status, param.cc, choiceValue(param, kept)]];
    if (param.seven) return [[status, param.cc, kept]];
    return [[status, param.cc, kept >> 7], [status, param.lsb, kept & 0x7F]];
  }

  // A 7-bit controller value as the kept value: the choice, or the knob's position.
  function fromController(param, value) {
    if (param.type === "select") return choiceOf(param, value);
    if (param.seven) return value;
    return Math.round((value / 127) * 16383);
  }

  // A kept value as 0 to 127, as drawn knob movements and lanes use.
  const toSeven = (param, value) => (param.type === "select" ? choiceValue(param, value) : param.seven ? value : Math.round(value / 129));

  // The kept value as shown on the panel.
  function describe(param, value) {
    if (param.type === "select") return param.options[clamp(param, value)];
    const share = value / top(param);
    if (param.type === "bipolar") return `${share >= 0.5 ? "+" : ""}${Math.round((share - 0.5) * 200)}`;
    return String(Math.round(share * 100));
  }

  const defaults = () => Object.fromEntries(ALL.map((param) => [param.id, param.default]));

  return {
    GLOBALS, ALL, BY_CC, BY_ID, BY_LSB, DIVIDER, SECTIONS, choiceOf, choiceValue, clamp, defaults, describe, fromController, isSlider, messages, toSeven, top };
})();

if (typeof module !== "undefined") module.exports = MinitaurParams;
