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

   Moog doesn't document the messages. These are the ones the Moog Minitaur Editor (3.x)
   sends and expects, as its own code builds and checks them:
   - 06 03 asks for the sound the Minitaur is playing. It answers with a preset marked 04 00.
   - 06 04 NN asks for preset NN. It answers with a preset marked 05 05.
   - A preset marked 05 03 NN in its header is stored in preset NN.
   - 06 05 asks for the global settings. They come back marked 07 00, 183 bytes long, with
     values packed as in a preset; 23 nn 00 vv 00 sets global setting nn to choice vv.
   Presets read from the Minitaur are kept with the header the editor's files have (04 01),
   so files made here open in the editor too. */
const MinitaurSounds = (() => {
  const HEADER = [0xF0, 0x04, 0x08, 0x04, 0x01];
  const MOOG = [0xF0, 0x04, 0x08];
  const LENGTH = 381;
  const VALUES = 116;
  const DATA_AT = 32;
  const NAME_LENGTH = 16;
  const SLOTS = 128;
  const FACTORY_COUNT = 94;
  // The editor's requests: 06, what's asked for, a preset number where it needs one, then 0s.
  const request = (what, number = 0) => [0xF0, 0x04, 0x08, 0x06, what, number, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0xF7];
  const REQUEST_CURRENT = request(0x03);
  const REQUEST_GLOBALS = request(0x05);
  const requestPreset = (slot) => request(0x04, slot);
  const GLOBALS_LENGTH = 183;
  // The header the editor writes on every preset, after F0 04 08 04 01.
  const HEAD = [0xF0, 0x04, 0x08, 0x04, 0x01, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0x60, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0x01];

  // A preset: from a file (04 01), the sound playing (04 00), or a stored one (05 05).
  const isPatch = (bytes) => bytes.length === LENGTH && MOOG.every((byte, index) => bytes[index] === byte)
    && (bytes[3] === 0x04 || bytes[3] === 0x05) && bytes[LENGTH - 1] === 0xF7;
  const isGlobals = (bytes) => bytes.length === GLOBALS_LENGTH && MOOG.every((byte, index) => bytes[index] === byte)
    && bytes[3] === 0x07 && bytes[GLOBALS_LENGTH - 1] === 0xF7;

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

  /* The message that stores a preset in preset number slot, as the editor sends it: the
     preset with the first 23 bytes of its header replaced by 05 03, the number, and 0s. */
  function storeMessage(patch, slot) {
    const bytes = writeTo(patch, slot);
    const head = [0xF0, 0x04, 0x08, 0x05, 0x03, slot, ...Array(16).fill(0), 0x01];
    head.forEach((byte, index) => { bytes[index] = byte; });
    return bytes;
  }

  // A preset as the editor's files keep it, whatever header it came with.
  const asFile = (patch) => fromValues(values(patch), HEAD);

  // The global settings in a reply, by where each is (at).
  function globals(bytes) {
    const list = [];
    for (let at = DATA_AT; at + 2 < bytes.length - 1; at += 3) {
      list.push(((bytes[at] & 0x0F) << 12) | ((bytes[at + 1] & 0x3F) << 6) | (bytes[at + 2] & 0x3F));
    }
    return list;
  }

  // The message that sets a global setting, by its SysEx number, to a choice.
  const setGlobal = (sysex, choice) => [0xF0, 0x04, 0x08, 0x23, sysex & 0x7F, 0x00, choice & 0x7F, 0x00, 0xF7];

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
    FACTORY, FACTORY_COUNT, LENGTH, REQUEST_CURRENT, REQUEST_GLOBALS, SLOTS, VALUES,
    asFile, checksum, controllers, factoryName, fromHex, fromSettings, fromValues, globals, isGlobals, isPatch, isValid, patchName,
    rename, requestPreset, sameSound, setGlobal, settings, slotOf, split, storeMessage, toHex, values, writeTo,
  };
})();

if (typeof module !== "undefined") module.exports = MinitaurSounds;
