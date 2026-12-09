const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const scope = {
  window: {},
  ArrayBuffer,
  Uint8Array,
  DataView,
  TextDecoder,
  DOMException,
  clearInterval,
  cancelAnimationFrame() {},
};
vm.runInNewContext(fs.readFileSync("src/midi-player.js", "utf8"), scope);
const Player = scope.window.MidiPlayer;
const vlq = (v) => {
  const a = [v & 127];
  while ((v >>= 7)) a.unshift((v & 127) | 128);
  return a;
};
const chunk = (name, data) => [
  ...Buffer.from(name),
  0,
  0,
  data.length >> 8,
  data.length & 255,
  ...data,
];
const midi = (tracks, { format = 1, division = 480 } = {}) =>
  Uint8Array.from([
    ...chunk("MThd", [
      0,
      format,
      0,
      tracks.length,
      division >> 8,
      division & 255,
    ]),
    ...tracks.flatMap((t) => chunk("MTrk", t)),
  ]).buffer;
const end = [0, 255, 47, 0];
const track = [
  0,
  255,
  3,
  5,
  ...Buffer.from("Piano"),
  0,
  144,
  60,
  100,
  ...vlq(480),
  128,
  60,
  0,
  ...end,
];

test("parses format 0, duration, track names and velocity", () => {
  const p = Player.parse(midi([track], { format: 0 }));
  assert.equal(p.tracks.length, 1);
  assert.equal(p.tracks[0].name, "Piano");
  assert.equal(p.notes.length, 1);
  assert.equal(p.notes[0].dur, 0.5);
  assert.equal(p.notes[0].vel, 100 / 127);
  assert.equal(p.duration, 0.5);
});
test("uses tempo map across tracks, default tempo before first event", () => {
  const p = Player.parse(
    midi([
      [...vlq(480), 255, 81, 3, 15, 66, 64, ...end],
      [0, 144, 60, 100, ...vlq(960), 128, 60, 0, ...end],
    ]),
  );
  assert.equal(p.duration, 1.5);
  assert.equal(p.notes[0].dur, 1.5);
});
test("running status + velocity zero turns a note off", () => {
  const p = Player.parse(midi([[0, 144, 60, 100, ...vlq(480), 60, 0, ...end]]));
  assert.equal(p.notes.length, 1);
  assert.equal(p.duration, 0.5);
});
test("channel identity prevents pitch collisions; drums stay per note", () => {
  const p = Player.parse(
    midi([
      [
        0,
        144,
        60,
        100,
        0,
        145,
        60,
        70,
        0,
        153,
        36,
        100,
        ...vlq(240),
        129,
        60,
        0,
        ...vlq(240),
        128,
        60,
        0,
        0,
        137,
        36,
        0,
        ...end,
      ],
    ]),
  );
  assert.equal(p.notes.length, 3);
  assert.equal(p.notes.filter((n) => n.drum).length, 1);
  assert.deepEqual(Array.from(p.notes.map((n) => n.dur)), [0.25, 0.5, 0.5]);
});
test("overlapping same-pitch note-ons are paired FIFO", () => {
  const p = Player.parse(
    midi([
      [
        0,
        144,
        60,
        100,
        ...vlq(120),
        144,
        60,
        90,
        ...vlq(120),
        128,
        60,
        0,
        ...vlq(240),
        128,
        60,
        0,
        ...end,
      ],
    ]),
  );
  assert.equal(p.notes.length, 2);
  assert.equal(p.notes[0].dur, 0.25);
  assert.equal(p.notes[1].dur, 0.375);
});
test("SMPTE timing does not apply tempo", () => {
  const p = Player.parse(midi([track], { division: (231 << 8) | 40 }));
  assert.equal(p.duration, 0.48);
});
test("format 2 is clearly rejected", () =>
  assert.throws(
    () => Player.parse(midi([track], { format: 2 })),
    /formato 0 y 1/,
  ));
test("truncated header, tracks, metadata, VLQ and missing running status reject", () => {
  for (const b of [
    new ArrayBuffer(2),
    midi([[0, 255, 3, 255]]),
    midi([[255, 255, 255, 255, 1]]),
    midi([[0, 60, 100, ...end]]),
    midi([track]).slice(0, 30),
  ])
    assert.throws(() => Player.parse(b));
});
test("empty MIDI does not pretend to play", () =>
  assert.throws(() => Player.parse(midi([end])), /no contiene notas/));
test("mute state toggles by contiguous visible-track index", () => {
  const p = new Player();
  p.tracks = Player.parse(midi([end, track, track])).tracks;
  assert.equal(p.tracks[1].index, 1);
  assert.equal(p.toggleTrack(1), true);
  assert.equal(p.toggleTrack(1), false);
});
test("volume and seek are bounded", () => {
  const p = new Player();
  p.duration = 12;
  p.setVolume(3);
  assert.equal(p.volume, 1);
  p.setVolume(-1);
  assert.equal(p.volume, 0);
  p.seek(100);
  assert.equal(p.position, 12);
  p.seek(-10);
  assert.equal(p.position, 0);
});
module.exports = { midi, track, vlq, end };

test("pause invalidates a play waiting for AudioContext activation", async () => {
  const p = new Player();
  p.notes = [{ start: 0, dur: 1 }];
  p.duration = 1;
  let activate;
  p.activate = () => new Promise((resolve) => (activate = resolve));
  const pending = p.play();
  p.pause();
  activate();
  await pending;
  assert.equal(p.playing, false);
  assert.equal(p.voices.size, 0);
});
test("stop invalidates a play waiting for AudioContext activation", async () => {
  const p = new Player();
  p.notes = [{ start: 0, dur: 1 }];
  p.duration = 1;
  let activate;
  p.activate = () => new Promise((resolve) => (activate = resolve));
  const pending = p.play();
  p.stop();
  activate();
  await pending;
  assert.equal(p.playing, false);
  assert.equal(p.voices.size, 0);
});
