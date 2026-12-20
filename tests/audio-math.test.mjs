import assert from 'node:assert/strict';
import test from 'node:test';
import { bitrateKbps, sizeAtTarget, worthCompressing } from '../lib/audio-math.ts';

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
