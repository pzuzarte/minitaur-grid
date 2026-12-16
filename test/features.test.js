"use strict";
const assert = require("node:assert/strict");
const { test } = require("node:test");
const Backup = require("../backup.js");
const Music = require("../music.js");
const MinitaurParams = require("../params.js");

const options = { scales: Music.SCALES, params: MinitaurParams.BY_ID };

const fullState = () => ({
  root: 2,
  scale: "minor",
  bpm: 98,
  chain: "1 2",
  chainOn: true,
  slots: Array.from({ length: 16 }, (_, index) => ({
    bars: 1,
    notes: index ? [] : [{ time: 0, note: 36, velocity: 1, length: 240, probability: 100 }],
    ...(index ? {} : { lanes: { "filter.cutoff": [{ time: 0, value: 10 }] } }),
  })),
});

test("every setting has a unique id, name, controller and place in a preset", () => {
  const ids = MinitaurParams.ALL.map((param) => param.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const param of MinitaurParams.ALL) assert.ok(param.name && param.help && param.cc !== undefined && param.at !== undefined, param.id);
  const ccs = MinitaurParams.ALL.map((param) => param.cc);
  assert.equal(new Set(ccs).size, ccs.length, "no two settings share a controller");
  const at = MinitaurParams.ALL.map((param) => param.at);
  assert.equal(new Set(at).size, at.length, "no two settings share a place");
  assert.ok(at.every((place) => place > 16 && place < 115), "none overlaps the name or the checksum");
});

test("controllers match Moog's published list", () => {
  const cc = (id) => MinitaurParams.BY_ID.get(id).cc;
  assert.equal(cc("filter.cutoff"), 19);
  assert.equal(cc("filter.res"), 21);
  assert.equal(cc("vca.attack"), 28);
  assert.equal(cc("vcf.release"), 26);
  assert.equal(cc("glide.rate"), 5);
  assert.equal(MinitaurParams.BY_CC.get(80).id, "osc.sync");
  assert.equal(MinitaurParams.BY_LSB.get(51).id, "filter.cutoff");
});

test("a knob is sent in 14 bits, its controller and then its fine one, and read back from 7", () => {
  const cutoff = MinitaurParams.BY_ID.get("filter.cutoff");
  assert.deepEqual(MinitaurParams.messages(cutoff, 16383, 0), [[0xB0, 19, 127], [0xB0, 51, 127]]);
  assert.deepEqual(MinitaurParams.messages(cutoff, 8193, 2), [[0xB2, 19, 64], [0xB2, 51, 1]]);
  assert.equal(MinitaurParams.fromController(cutoff, 0), 0);
  assert.equal(MinitaurParams.fromController(cutoff, 127), 16383);
  const velocity = MinitaurParams.BY_ID.get("filter.vel");
  assert.deepEqual(MinitaurParams.messages(velocity, 100, 0), [[0xB0, 89, 100]]);
});

test("a choice is sent as a value inside its range, and any value reads back as the choice it falls in", () => {
  const divider = MinitaurParams.BY_ID.get("lfo.divider");
  for (let index = 0; index < divider.options.length; index += 1) {
    const [[, , value]] = MinitaurParams.messages(divider, index);
    assert.equal(MinitaurParams.choiceOf(divider, value), index);
  }
  const priority = MinitaurParams.BY_ID.get("key.priority");
  assert.deepEqual([0, 1, 2].map((index) => MinitaurParams.messages(priority, index)[0][2]), [21, 64, 106]);
  for (let value = 0; value < 128; value += 1) assert.ok(MinitaurParams.choiceOf(priority, value) <= 2);
});

test("only knobs can be drawn as knob movements", () => {
  const drawable = MinitaurParams.ALL.filter((param) => MinitaurParams.isSlider(param));
  assert.ok(drawable.length > 20);
  assert.ok(drawable.every((param) => param.type !== "select"));
});

test("a backup restores every pattern and its knob movements", () => {
  const back = Backup.unpack(JSON.parse(JSON.stringify(Backup.pack(fullState(), new Date(0)))), options);
  assert.deepEqual(back.slots[0], fullState().slots[0]);
  assert.equal(back.chain, "1 2");
});

test("a damaged or unrelated backup is refused", () => {
  const damaged = (change) => {
    const file = JSON.parse(JSON.stringify(Backup.pack(fullState())));
    change(file);
    return file;
  };
  assert.throws(() => Backup.unpack({ app: "protein-grid" }, options), /isn't a Bass Station Grid backup/);
  assert.throws(() => Backup.unpack(damaged((f) => { f.version = 2; }), options), /different version/);
  assert.throws(() => Backup.unpack(damaged((f) => { f.slots[0].lanes = { nonsense: [] }; }), options), /knob movement/);
});
