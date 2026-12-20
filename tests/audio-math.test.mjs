import assert from 'node:assert/strict';
import test from 'node:test';
import { bitrateKbps, loudnessBySecond, mpegSampleRate, sameSound, sizeAtTarget, worthCompressing } from '../lib/audio-math.ts';

test('bitrate comes from size and length', () => {
  assert.equal(Math.round(bitrateKbps(2_400_000, 200)), 96);
  assert.equal(bitrateKbps(0, 200), 0);
  assert.equal(bitrateKbps(1000, 0), 0);
});

test('only files clearly above the target are worth compressing', () => {
  assert.equal(worthCompressing(12_327_032, 308), true);
  assert.equal(worthCompressing(2_400_000, 200), false);
  assert.equal(worthCompressing(2_700_000, 200), false);
  assert.equal(worthCompressing(2_800_000, 200), true);
  assert.equal(worthCompressing(1_700_000, 200, 64), false);
  assert.equal(worthCompressing(2_000_000, 200, 64), true);
});

test('expected size at the target bitrate', () => {
  assert.equal(sizeAtTarget(200), 2_400_000);
  assert.equal(sizeAtTarget(200, 64), 1_600_000);
});

test('sample rate is read from the first audio frame', () => {
  assert.equal(mpegSampleRate(Uint8Array.from([0xff, 0xfb, 0x78, 0x04])), 32000);
  assert.equal(mpegSampleRate(Uint8Array.from([0x00, 0x49, 0xff, 0xfb, 0x90, 0x00])), 44100);
  assert.equal(mpegSampleRate(Uint8Array.from([0xff, 0xf3, 0x64, 0xc4])), 24000);
  assert.equal(mpegSampleRate(Uint8Array.from([0x49, 0x44, 0x33, 0x04])), 0);
});

test('loudness is measured per whole second across channels', () => {
  const rate = 4;
  const left = Float32Array.from([0.5, -0.5, 0.5, -0.5, 0, 0, 0, 0, 1, 1]);
  const right = Float32Array.from([0.5, -0.5, 0.5, -0.5, 0, 0, 0, 0, 1, 1]);
  assert.deepEqual(loudnessBySecond([left, right], rate), [0.5, 0]);
  assert.deepEqual(loudnessBySecond([], rate), []);
});

test('a re-encoded file must be as long and as loud as its source', () => {
  // Twenty seconds with sound and one silent second.
  const source = [0.1, 0.2, 0.05, 0, 0.3, 0.12, 0.2, 0.2, 0.1, 0.15, 0.1, 0.2, 0.05, 0.3, 0.12, 0.2, 0.2, 0.1, 0.15, 0.1, 0.2];
  assert.equal(sameSound(source, source.map((value) => value * 0.95)), true);
  // One odd second in twenty is tolerated, more is not.
  assert.equal(sameSound(source, source.map((value, index) => (index === 4 ? 0.05 : value))), true);
  assert.equal(sameSound(source, source.map((value, index) => (index > 5 ? 0.01 : value))), false);
  // Silence where there was sound: the fault this check exists for.
  assert.equal(sameSound(source, source.map(() => 0)), false);
  assert.equal(sameSound(source, source.map((value) => value * 0.3)), false);
  // Wrong length.
  assert.equal(sameSound(source, source.slice(0, 17)), false);
  assert.equal(sameSound([], []), false);
  // A silent recording stays silent.
  assert.equal(sameSound([0, 0, 0], [0, 0.001, 0]), true);
  assert.equal(sameSound([0, 0, 0], [0, 0.2, 0]), false);
});
