import assert from 'node:assert/strict';
import test from 'node:test';
import { afterLoadFailure, countsAsPlay, nextIndex, pickRandom, queueFromSearch, sleepMinutesLeft } from '../lib/listener/queue.ts';

test('next moves forward inside the list', () => {
  assert.equal(nextIndex(0, 3, 'off', false), 1);
  assert.equal(nextIndex(1, 3, 'all', true), 2);
});

test('the end of the list stops by itself only when repeat is off', () => {
  assert.equal(nextIndex(2, 3, 'off', true), null);
  assert.equal(nextIndex(2, 3, 'all', true), 0);
  assert.equal(nextIndex(2, 3, 'off', false), 0);
});

test('repeat one replays the same track only when it ended by itself', () => {
  assert.equal(nextIndex(1, 3, 'one', true), 1);
  assert.equal(nextIndex(1, 3, 'one', false), 2);
});

test('an empty list has nothing to play next', () => {
  assert.equal(nextIndex(0, 0, 'all', true), null);
});

test('shuffle never repeats a track before the round is over', () => {
  const played = [];
  let index = 0;
  const seen = new Set([0]);
  for (let step = 0; step < 4; step++) {
    const pick = pickRandom(index, 5, played, () => 0.999);
    assert.equal(pick.reset, false);
    assert.equal(seen.has(pick.target), false);
    played.push(index);
    index = pick.target;
    seen.add(index);
  }
  assert.equal(seen.size, 5);
  const again = pickRandom(index, 5, played, () => 0);
  assert.equal(again.reset, true);
  assert.notEqual(again.target, index);
});

test('shuffle with a single track stays on it', () => {
  assert.deepEqual(pickRandom(0, 1, [], () => 0.5), { target: 0, reset: false });
});

test('the sleep timer reports whole minutes left', () => {
  assert.equal(sleepMinutesLeft(null, 1000), 0);
  assert.equal(sleepMinutesLeft(1000, 2000), 0);
  assert.equal(sleepMinutesLeft(60001, 0), 2);
  assert.equal(sleepMinutesLeft(15 * 60000, 0), 15);
});

test('a play counts after 30 seconds, or half of a short track', () => {
  assert.equal(countsAsPlay(29, 200), false);
  assert.equal(countsAsPlay(30, 200), true);
  assert.equal(countsAsPlay(10, 20), true);
  assert.equal(countsAsPlay(9, 20), false);
  assert.equal(countsAsPlay(0, 0), false);
  assert.equal(countsAsPlay(31, Number.NaN), true);
});

test('a track that will not load is tried again once, then passed over when it came by itself', () => {
  assert.equal(afterLoadFailure(0, true, true, 0), 'retry');
  assert.equal(afterLoadFailure(0, true, false, 0), 'retry');
  assert.equal(afterLoadFailure(1, true, true, 0), 'skip');
  // A track the listener tapped stays on screen with its error.
  assert.equal(afterLoadFailure(1, true, false, 0), 'stop');
  // Three broken tracks in a row: stop instead of running through the whole list.
  assert.equal(afterLoadFailure(1, true, true, 2), 'skip');
  assert.equal(afterLoadFailure(1, true, true, 3), 'stop');
  // Without a connection there is nothing to try.
  assert.equal(afterLoadFailure(0, false, true, 0), 'stop');
});

test('playing from search results carries on into the rest of the list', () => {
  const all = ['a', 'b', 'c', 'd', 'e'];
  assert.deepEqual(queueFromSearch(['d', 'b'], all), ['d', 'b', 'a', 'c', 'e']);
  assert.deepEqual(queueFromSearch(['c'], all), ['c', 'a', 'b', 'd', 'e']);
  // No search: the list itself, untouched.
  assert.equal(queueFromSearch(all, all), all);
  assert.deepEqual(queueFromSearch([], all), all);
});
