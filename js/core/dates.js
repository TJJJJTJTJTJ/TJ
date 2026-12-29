// Days are stored as local 'YYYY-MM-DD' keys, so they sort and compare as text.
const toKey = (date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
const toDate = (key) => new Date(`${key}T12:00:00`); // noon avoids daylight-saving jumps

export const todayKey = () => toKey(new Date());

export function shiftDay(key, days) {
  const date = toDate(key);
  date.setDate(date.getDate() + days);
  return toKey(date);
}

export function dayName(key) {
  if (key === todayKey()) return 'Today';
  if (key === shiftDay(todayKey(), -1)) return 'Yesterday';
  return toDate(key).toLocaleDateString('en-GB', { weekday: 'long' });
}

export function dayDate(key) {
  const sameYear = key.slice(0, 4) === todayKey().slice(0, 4);
  return toDate(key).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: sameYear ? undefined : 'numeric' });
}
