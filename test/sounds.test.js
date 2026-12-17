"use strict";
const assert = require("node:assert/strict");
const { test } = require("node:test");
const MinitaurSounds = require("../sounds.js");
const MinitaurParams = require("../params.js");

// A made-up preset, the way the Minitaur and its editor store one, for the given location.
const preset = (slot, name = "Test Sound", fill = 5000) => {
  const list = Array(MinitaurSounds.VALUES).fill(0);
  list[0] = slot;
  for (let index = 0; index < name.length; index += 1) list[1 + index] = name.charCodeAt(index);
  for (const param of MinitaurParams.ALL) list[param.at] = param.type === "select" ? param.options.length - 1 : param.seven ? 100 : fill;
  return MinitaurSounds.fromValues(list);
};

test("a preset is 381 bytes, three to a value, with a checksum that makes the values add up", () => {
  const bytes = preset(7);
  assert.equal(bytes.length, 381);
  assert.deepEqual(bytes.slice(0, 5), [0xF0, 0x04, 0x08, 0x04, 0x01]);
  assert.equal(bytes.at(-1), 0xF7);
  assert.ok(MinitaurSounds.isValid(bytes));
  const sum = MinitaurSounds.values(bytes).reduce((total, value) => total + value, 0);
  assert.equal(sum & 0xFFFF, 0);
  assert.ok(bytes.every((byte, index) => index === 0 || index === bytes.length - 1 || byte < 0x80), "only the ends are status bytes");
});

test("values survive being packed into a preset and read back", () => {
  const list = Array.from({ length: MinitaurSounds.VALUES }, (_, index) => (index * 977) % 16384);
  const back = MinitaurSounds.values(MinitaurSounds.fromValues(list));
  assert.deepEqual(back.slice(0, -1), list.slice(0, -1));
});

test("a preset's name, location and settings are read from it", () => {
  const bytes = preset(12, "Fat Bass");
  assert.equal(MinitaurSounds.patchName(bytes), "Fat Bass");
  assert.equal(MinitaurSounds.slotOf(bytes), 12);
  const kept = MinitaurSounds.settings(bytes, MinitaurParams);
  assert.equal(kept["filter.cutoff"], 5000);
  assert.equal(kept["filter.vel"], 100);
  assert.equal(kept["lfo.divider"], 20);
});

test("settings made into a preset and read back are the same, and what the page doesn't know is kept", () => {
  const base = MinitaurSounds.values(preset(3));
  base[60] = 1234; // A value this page has no setting for.
  const baseBytes = MinitaurSounds.fromValues(base);
  const kept = { ...MinitaurSounds.settings(baseBytes, MinitaurParams), "filter.cutoff": 16383, "glide.type": 1 };
  const made = MinitaurSounds.fromSettings(kept, MinitaurParams, { name: "Edited", slot: 9, base: baseBytes });
  assert.ok(MinitaurSounds.isValid(made));
  assert.deepEqual(MinitaurSounds.settings(made, MinitaurParams), kept);
  assert.equal(MinitaurSounds.values(made)[60], 1234);
  assert.equal(MinitaurSounds.patchName(made), "Edited");
  assert.equal(MinitaurSounds.slotOf(made), 9);
  const fresh = MinitaurSounds.fromSettings(MinitaurParams.defaults(), MinitaurParams, { name: "Init" });
  assert.ok(MinitaurSounds.isValid(fresh));
  assert.equal(MinitaurSounds.patchName(fresh), "Init");
});

test("names are cut to the 16 letters the Minitaur keeps", () => {
  const renamed = MinitaurSounds.rename(preset(1), "A very long name for a sound");
  assert.equal(MinitaurSounds.patchName(renamed), "A very long name");
  assert.ok(MinitaurSounds.isValid(renamed));
});

test("a preset becomes a message to store it in another location, leaving the sound alone", () => {
  const bytes = preset(3);
  const stored = MinitaurSounds.writeTo(bytes, 100);
  assert.equal(MinitaurSounds.slotOf(stored), 100);
  assert.ok(MinitaurSounds.isValid(stored));
  assert.ok(MinitaurSounds.sameSound(bytes, stored));
});

test("the same sound stored in two locations counts as one, and a different one doesn't", () => {
  assert.ok(MinitaurSounds.sameSound(preset(1), preset(50)));
  assert.ok(!MinitaurSounds.sameSound(preset(1), preset(1, "Test Sound", 6000)));
  assert.ok(!MinitaurSounds.sameSound(preset(1), preset(1, "Other")));
});

test("a file of several presets splits into them, skipping anything else", () => {
  const other = [0xF0, 0x41, 0x10, 0x42, 0xF7];
  const bytes = [...preset(3), ...other, ...preset(4, "Two"), 0x00, 0x12];
  const found = MinitaurSounds.split(new Uint8Array(bytes));
  assert.deepEqual(found.map(MinitaurSounds.slotOf), [3, 4]);
  assert.equal(MinitaurSounds.patchName(found[1]), "Two");
});

test("presets survive being stored as text, and damaged text is refused", () => {
  const bytes = preset(5);
  assert.deepEqual(MinitaurSounds.fromHex(MinitaurSounds.toHex(bytes)), bytes);
  assert.throws(() => MinitaurSounds.fromHex("f00408"), /damaged/);
  assert.throws(() => MinitaurSounds.fromHex("zz"), /damaged/);
});

test("a preset is sent as every setting's controllers, knobs in 14 bits", () => {
  const messages = MinitaurSounds.controllers(preset(2), MinitaurParams, 3);
  const knobs = MinitaurParams.ALL.filter((param) => param.type !== "select" && !param.seven).length;
  assert.equal(messages.length, MinitaurParams.ALL.length + knobs);
  assert.ok(messages.every(([status, cc, value]) => status === 0xB3 && cc < 128 && value < 128));
  const cutoff = messages.findIndex(([, cc]) => cc === 19);
  assert.deepEqual(messages.slice(cutoff, cutoff + 2), [[0xB3, 19, 5000 >> 7], [0xB3, 51, 5000 & 127]]);
});

test("the requests are the Moog editor's", () => {
  const hex = (bytes) => bytes.map((byte) => byte.toString(16).padStart(2, "0")).join(" ");
  assert.equal(hex(MinitaurSounds.REQUEST_CURRENT), "f0 04 08 06 03 00 00 00 00 00 00 00 00 00 00 00 f7");
  assert.equal(hex(MinitaurSounds.REQUEST_GLOBALS), "f0 04 08 06 05 00 00 00 00 00 00 00 00 00 00 00 f7");
  assert.equal(hex(MinitaurSounds.requestPreset(17)), "f0 04 08 06 04 11 00 00 00 00 00 00 00 00 00 00 f7");
  assert.equal(hex(MinitaurSounds.setGlobal(19, 1)), "f0 04 08 23 13 00 01 00 f7");
});

test("a preset is stored with the editor's header, its number in it, and the sound left alone", () => {
  const bytes = preset(3);
  const stored = MinitaurSounds.storeMessage(bytes, 100);
  assert.equal(stored.length, 381);
  assert.deepEqual(stored.slice(0, 6), [0xF0, 0x04, 0x08, 0x05, 0x03, 100]);
  assert.ok(stored.slice(6, 22).every((byte) => byte === 0));
  assert.equal(stored[22], 1);
  assert.ok(MinitaurSounds.isPatch(stored));
  assert.ok(MinitaurSounds.sameSound(bytes, stored));
});

test("presets the Minitaur sends are recognised, and kept as the editor's files keep them", () => {
  const sent = preset(9);
  sent[3] = 0x05; sent[4] = 0x05;
  assert.ok(MinitaurSounds.isPatch(sent));
  const file = MinitaurSounds.asFile(sent);
  assert.deepEqual(file.slice(0, 5), [0xF0, 0x04, 0x08, 0x04, 0x01]);
  assert.ok(MinitaurSounds.isValid(file));
  assert.ok(MinitaurSounds.sameSound(sent, file));
  const other = preset(9);
  other[3] = 0x07;
  assert.ok(!MinitaurSounds.isPatch(other));
});

test("global settings are read from their places in the reply", () => {
  const list = Array(50).fill(0);
  for (const setting of MinitaurParams.GLOBALS) list[setting.at] = setting.options.length - 1;
  const bytes = [0xF0, 0x04, 0x08, 0x07, 0x00, ...Array(27).fill(0)];
  for (const value of list) bytes.push(0x40 | (value >> 12), (value >> 6) & 0x3F, value & 0x3F);
  bytes.push(0xF7);
  assert.equal(bytes.length, 183);
  assert.ok(MinitaurSounds.isGlobals(bytes));
  const back = MinitaurSounds.globals(bytes);
  for (const setting of MinitaurParams.GLOBALS) assert.equal(back[setting.at], setting.options.length - 1, setting.id);
});

test("every global setting has its own number and place", () => {
  const numbers = MinitaurParams.GLOBALS.map((setting) => setting.sysex);
  assert.equal(new Set(numbers).size, numbers.length);
  assert.equal(new Set(MinitaurParams.GLOBALS.map((setting) => setting.at)).size, numbers.length);
  assert.ok(MinitaurParams.GLOBALS.every((setting) => setting.options.length <= 128 && setting.help));
});

test("the factory names are kept by location, 1 to 94", () => {
  assert.equal(MinitaurSounds.FACTORY.filter(Boolean).length, MinitaurSounds.FACTORY_COUNT);
  assert.equal(MinitaurSounds.factoryName(21), "Acid Bass 1");
  assert.equal(MinitaurSounds.factoryName(0), "No preset");
  assert.equal(MinitaurSounds.factoryName(120), "Preset 120");
});
