import assert from 'node:assert/strict';
import test from 'node:test';
import { id3Size, parseId3 } from '../lib/id3.ts';

function syncsafe(size) {
  return [(size >> 21) & 0x7f, (size >> 14) & 0x7f, (size >> 7) & 0x7f, size & 0x7f];
}

function frame(id, body, version) {
  const size = version === 4 ? syncsafe(body.length) : [(body.length >> 24) & 255, (body.length >> 16) & 255, (body.length >> 8) & 255, body.length & 255];
  return [...Buffer.from(id, 'latin1'), ...size, 0, 0, ...body];
}

function tag(version, frames) {
  const body = frames.flat();
  return Uint8Array.from([0x49, 0x44, 0x33, version, 0, 0, ...syncsafe(body.length), ...body]);
}

test('a file without a tag gives nothing', () => {
  const bytes = Uint8Array.from([0xff, 0xfb, 0x90, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(id3Size(bytes), 0);
  assert.deepEqual(parseId3(bytes), { title: null, artist: null, picture: null });
});

test('reads UTF-8 text from a v2.4 tag', () => {
  const bytes = tag(4, [
    frame('TIT2', [3, ...Buffer.from('رمز الصمود', 'utf8')], 4),
    frame('TPE1', [3, ...Buffer.from('إبراهيم الأحمد', 'utf8')], 4),
  ]);
  const result = parseId3(bytes);
  assert.equal(result.title, 'رمز الصمود');
  assert.equal(result.artist, 'إبراهيم الأحمد');
});

test('reads UTF-16 text with a byte order mark from a v2.3 tag', () => {
  const bytes = tag(3, [frame('TIT2', [1, 0xff, 0xfe, ...Buffer.from('ما وهنا', 'utf16le')], 3)]);
  assert.equal(parseId3(bytes).title, 'ما وهنا');
});

test('reads Arabic written as Windows-1256 by older tools', () => {
  const bytes = tag(3, [frame('TPE1', [0, 0xce, 0xc7, 0xe1, 0xcf], 3)]);
  assert.equal(parseId3(bytes).artist, 'خالد');
});

test('ignores a website address left in the tag', () => {
  const bytes = tag(3, [frame('TPE1', [3, ...Buffer.from('www.example.com', 'utf8')], 3)]);
  assert.equal(parseId3(bytes).artist, null);
});

test('ignores the name of a download site written in Arabic', () => {
  const bytes = tag(3, [frame('TPE1', [3, ...Buffer.from('شبكة الأناشيد', 'utf8')], 3)]);
  assert.equal(parseId3(bytes).artist, null);
});

test('extracts the cover picture', () => {
  const image = [0xff, 0xd8, 0xff, 0xe0, 1, 2, 3];
  const body = [0, ...Buffer.from('image/jpeg', 'latin1'), 0, 3, 0, ...image];
  const result = parseId3(tag(3, [frame('APIC', body, 3)]));
  assert.equal(result.picture.mime, 'image/jpeg');
  assert.deepEqual([...result.picture.data], image);
});
