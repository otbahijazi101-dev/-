import assert from 'node:assert/strict';
import test from 'node:test';
import { countLabel, foldArabic, formatListened, formatTime } from '../lib/listener/text.ts';

test('search folding ignores hamzas, diacritics and ta marbuta', () => {
  assert.equal(foldArabic('إرفع الرأس أبياً'), foldArabic('ارفع الراس ابيا'));
  assert.equal(foldArabic('غُربة'), 'غربه');
  assert.equal(foldArabic('  مشمشاية   يا  '), 'مشمشايه يا');
});

test('time is shown as minutes and seconds, with hours only when needed', () => {
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(65), '1:05');
  assert.equal(formatTime(3725), '1:02:05');
  assert.equal(formatTime(Number.NaN), '0:00');
});

test('track counts follow Arabic number agreement', () => {
  assert.equal(countLabel(1), 'نشيد واحد');
  assert.equal(countLabel(2), 'نشيدان');
  assert.equal(countLabel(5), '5 أناشيد');
  assert.equal(countLabel(45), '45 نشيدًا');
});

test('listening time is written in words, to the minute', () => {
  assert.equal(formatListened(0), '');
  assert.equal(formatListened(-5), '');
  assert.equal(formatListened(40), 'أقل من دقيقة');
  assert.equal(formatListened(60), 'دقيقة');
  assert.equal(formatListened(130), 'دقيقتان');
  assert.equal(formatListened(5 * 60), '5 دقائق');
  assert.equal(formatListened(45 * 60), '45 دقيقة');
  assert.equal(formatListened(3600), 'ساعة');
  assert.equal(formatListened(2 * 3600 + 15 * 60), 'ساعتان و15 دقيقة');
  assert.equal(formatListened(3 * 3600 + 60), '3 ساعات ودقيقة');
  assert.equal(formatListened(12 * 3600 + 30 * 60 + 59), '12 ساعة و30 دقيقة');
});
