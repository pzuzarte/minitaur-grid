"use strict";
/* Minitaur presets as the Moog Minitaur Editor saves them: one 381-byte SysEx message,
   F0 04 08 (Moog, Minitaur) 04 01 and a 27-byte header, then 116 values of 16 bits, each
   sent as three bytes (0x40 plus its top 4 bits, then two lots of 6 bits), then F7.
   Worked out from the editor's factory presets:
   - value 0 is the preset's number on the Minitaur, where it's stored when sent;
   - values 1 to 16 are its name, a letter each, padded with 0;
   - the sound's settings follow, each at the place params.js gives it (at);
   - the last value is a checksum: the values before it add up to 0, in 16 bits.
   The Minitaur has 128 preset numbers; it comes with 94 presets in the first ones.

   The requests aren't documented by Moog. DUMP_ALL is reported to make it send every
   preset; SEND_SETTINGS to make it send its current settings as controllers. Both need
   checking on the synth. */
const MinitaurSounds = (() => {
  const HEADER = [0xF0, 0x04, 0x08, 0x04, 0x01];
  const LENGTH = 381;
  const VALUES = 116;
  const DATA_AT = 32;
  const NAME_LENGTH = 16;
  const SLOTS = 128;
  const FACTORY_COUNT = 94;
  const DUMP_ALL = [0xF0, 0x04, 0x08, 0x06, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xF7];
  const SEND_SETTINGS = [0xF0, 0x04, 0x08, 0x1B, 0x00, 0x00, 0xF7];
  // The header the editor writes on every preset, after F0 04 08 04 01.
  const HEAD = [0xF0, 0x04, 0x08, 0x04, 0x01, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0x60, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0x01];

  const isPatch = (bytes) => bytes.length === LENGTH && HEADER.every((byte, index) => bytes[index] === byte) && bytes[LENGTH - 1] === 0xF7;

  // The preset's 116 values.
  function values(bytes) {
    const list = [];
    for (let index = 0; index < VALUES; index += 1) {
      const at = DATA_AT + index * 3;
      list.push(((bytes[at] & 0x0F) << 12) | ((bytes[at + 1] & 0x3F) << 6) | (bytes[at + 2] & 0x3F));
    }
    return list;
  }

  const checksum = (list) => (0x10000 - (list.slice(0, VALUES - 1).reduce((sum, value) => sum + value, 0) & 0xFFFF)) & 0xFFFF;
  const isValid = (bytes) => isPatch(bytes) && values(bytes).at(-1) === checksum(values(bytes));

  // A preset message from 116 values, with its checksum worked out again.
  function fromValues(list, head = HEAD) {
    const kept = Array.from({ length: VALUES }, (_, index) => Math.max(0, Math.min(0xFFFF, Math.round(list[index] || 0))));
    kept[VALUES - 1] = checksum(kept);
    const bytes = head.slice(0, DATA_AT);
    for (const value of kept) bytes.push(0x40 | (value >> 12), (value >> 6) & 0x3F, value & 0x3F);
    bytes.push(0xF7);
    return bytes;
  }

  // Every preset in a file or a stream of messages, in order.
  function split(bytes) {
    const patches = [];
    let start = -1;
    for (let index = 0; index < bytes.length; index += 1) {
      if (bytes[index] === 0xF0) start = index;
      else if (bytes[index] === 0xF7 && start >= 0) {
        const message = Array.from(bytes.slice(start, index + 1));
        if (isPatch(message)) patches.push(message);
        start = -1;
      }
    }
    return patches;
  }

  const slotOf = (patch) => values(patch)[0];

  // The preset as a message storing it in preset number slot.
  function writeTo(patch, slot) {
    const list = values(patch);
    list[0] = slot;
    return fromValues(list, Array.from(patch));
  }

  function patchName(patch) {
    if (!isPatch(patch)) return "";
    const codes = values(patch).slice(1, 1 + NAME_LENGTH);
    const end = codes.indexOf(0);
    const kept = (end < 0 ? codes : codes.slice(0, end)).filter((code) => code >= 0x20 && code <= 0x7E);
    return String.fromCharCode(...kept).trim();
  }

  // The preset with another name, cut to the 16 letters the Minitaur keeps.
  function rename(patch, name) {
    const list = values(patch);
    const letters = String(name).replace(/[^\x20-\x7E]/g, "").slice(0, NAME_LENGTH);
    for (let index = 0; index < NAME_LENGTH; index += 1) list[1 + index] = index < letters.length ? letters.charCodeAt(index) : 0;
    return fromValues(list, Array.from(patch));
  }

  /* The settings in a preset, by params.js id, as stored. A few factory presets have a
     choice one past the last the editor lists, perhaps meaning "as the global setting",
     so values are kept as they are, and only sent as the nearest choice. */
  function settings(patch, params) {
    const list = values(patch);
    return Object.fromEntries(params.ALL.map((param) => [param.id, list[param.at]]));
  }

  // A preset from settings by id, a name and the number it's for.
  function fromSettings(kept, params, { name = "", slot = 0, base = null } = {}) {
    const list = base ? values(base) : Array(VALUES).fill(0);
    if (!base) {
      // What the factory presets have where this page doesn't know the meaning.
      list[75] = 16383;
    }
    for (const param of params.ALL) if (param.id in kept) list[param.at] = Math.max(0, Math.min(16383, Math.round(Number(kept[param.id]) || 0)));
    list[0] = slot;
    let bytes = fromValues(list, base ? Array.from(base) : HEAD);
    if (!base || (name && name !== patchName(base))) bytes = rename(bytes, name);
    return bytes;
  }

  // Every controller message that sets the preset's sound on the Minitaur, in order.
  function controllers(patch, params, channel = 0) {
    const kept = settings(patch, params);
    return params.ALL.flatMap((param) => params.messages(param, kept[param.id], channel));
  }

  // Two presets are the same sound if their settings and name match, wherever each was stored.
  const sameSound = (a, b) => {
    if (!isPatch(Array.from(a)) || !isPatch(Array.from(b))) return false;
    const one = values(a);
    const two = values(b);
    return one.every((value, index) => index === 0 || index === VALUES - 1 || value === two[index]);
  };

  // The factory presets' names, by the location each is stored in, from the files Moog gives
  // with its editor. Location 0 holds none.
  const FACTORY = [
    "", "BrighterFifth", "BrightWarble", "Dark Growl", "Fat(ter) Octave", "Ferdinand", "Gordon'ish",
    "HighRezzLead", "Major3Lead", "MinitaurSonix", "Muted Horn", "PowBass", "RezzBass (in yo", "RezzySweep",
    "Taurus I", "Taurus III Bass", "Taurus III Tuba", "Taurus III", "WestBoom", "Wowowow Bass", "Yeah_3Lead",
    "Acid Bass 1", "BottomBarrelBass", "Compact Pluck", "Compact Saw", "Dark RubberBand", "Detuned",
    "Double Saw", "Dry NoteSyncS 2", "Dry NoteSync Saw", "Fat D Tuna", "Fat Phase", "Fifths", "Heavy Roller",
    "Knocking Square", "Pluck Square", "PWM-ish", "Rezzy", "Saw", "Slap & Pluck Upr", "Square 5ths", "Square",
    "SuckerPunch", "Werking Man Bass", "By-tor's bane", "Noise Hit (add e", "Stoop", "Sub-Atmospheric", "Zap",
    "HS-Amiga Pong", "HS-Apocaplypse B", "HS-Battle Lines", "HS-Behind VCO 2", "HS-Born by Bass",
    "HS-Brain Tumbler", "HS-Fantastic Voy", "HS-Faster Please", "HS-Flappish Date", "HS-Grit Factor",
    "HS-Hot Plate_", "HS-Huber-Bully", "HS-Illusion Daze", "HS-Just Below th", "HS-Kandosphere2",
    "HS-Le' Pedal", "HS-Lead Lines", "HS-Light)_(Cycle", "HS-Magnus Opus", "HS-Model zEd", "HS-Red Zone!",
    "HS-Resting Rate", "HS-Retina Rattle", "HS-RollerSlaw", "HS-Something Sli", "HS-Stay Ins 2",
    "HS-Tar Bomb", "HS-Trench Alarm", "HS-Weeble Beans", "HS-Wet Donkey", "Mellow Moog Horn", "Organish B",
    "Plectrum Square", "Rezzy Uni-Square", "Tidy Bowl Lead", "Yet Another Soft", "Creepy Sweepy",
    "Slow Sweeper", "Bongo-Taur", "Sine Stomp 2", "Sine Stomp 3", "Sine Stomp", "5th stab",
    "Square Power Seq", "Stringy", "Stringy2",
  ];
  const factoryName = (slot) => FACTORY[slot] || (slot ? `Preset ${slot}` : "No preset");

  const toHex = (bytes) => Array.from(bytes).map((byte) => byte.toString(16).padStart(2, "0")).join("");
  function fromHex(text) {
    if (typeof text !== "string" || !/^([0-9a-f]{2})+$/i.test(text)) throw new Error("It has a damaged preset.");
    const bytes = [];
    for (let index = 0; index < text.length; index += 2) bytes.push(parseInt(text.slice(index, index + 2), 16));
    if (!isPatch(bytes)) throw new Error("It has a damaged preset.");
    return bytes;
  }

  return {
    DUMP_ALL, FACTORY, FACTORY_COUNT, LENGTH, SEND_SETTINGS, SLOTS, VALUES,
    checksum, controllers, factoryName, fromHex, fromSettings, fromValues, isPatch, isValid, patchName, rename, sameSound, settings, slotOf, split, toHex, values, writeTo,
  };
})();

if (typeof module !== "undefined") module.exports = MinitaurSounds;
