import assert from 'node:assert/strict';
import test from 'node:test';
import { countLabel, foldArabic, formatTime } from '../lib/listener/text.ts';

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
