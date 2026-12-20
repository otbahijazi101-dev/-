// Folds Arabic spelling variants so search ignores diacritics, hamzas and ta marbuta.
export function foldArabic(value: string) {
  return value
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = (total % 60).toString().padStart(2, '0');
  return hours ? `${hours}:${minutes.toString().padStart(2, '0')}:${secs}` : `${minutes}:${secs}`;
}

export function countLabel(count: number) {
  if (count === 0) return 'لا توجد أناشيد';
  if (count === 1) return 'نشيد واحد';
  if (count === 2) return 'نشيدان';
  if (count >= 3 && count <= 10) return `${count} أناشيد`;
  return `${count} نشيدًا`;
}

export function formatBytes(bytes: number) {
  if (!bytes || bytes <= 0) return '';
  const mb = bytes / (1024 * 1024);
  return mb >= 10 ? `${Math.round(mb)} ميجا` : `${mb.toFixed(1)} ميجا`;
}

function arabicCount(count: number, one: string, two: string, few: string, many: string) {
  if (count === 1) return one;
  if (count === 2) return two;
  return count >= 3 && count <= 10 ? `${count} ${few}` : `${count} ${many}`;
}

// A length of listening in words, to the minute: "ساعتان و15 دقيقة". Empty when nothing was heard.
export function formatListened(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 1) return 'أقل من دقيقة';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const hoursText = arabicCount(hours, 'ساعة', 'ساعتان', 'ساعات', 'ساعة');
  const minutesText = arabicCount(rest, 'دقيقة', 'دقيقتان', 'دقائق', 'دقيقة');
  if (!hours) return minutesText;
  return rest ? `${hoursText} و${minutesText}` : hoursText;
}
