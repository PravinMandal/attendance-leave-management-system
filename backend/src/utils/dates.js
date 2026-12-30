const pad = (value) => String(value).padStart(2, '0');

export function formatDateLocal(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function formatDateTimeLocal(date = new Date()) {
  return `${formatDateLocal(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function todayString() {
  return formatDateLocal(new Date());
}

export function currentMonthString() {
  return todayString().slice(0, 7);
}

export function isDateString(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

export function isMonthString(value) {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function parseDate(value) {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(value, amount) {
  const date = parseDate(value);
  date.setDate(date.getDate() + amount);
  return formatDateLocal(date);
}

export function monthBounds(month) {
  if (!isMonthString(month)) return null;
  const [y, m] = month.split('-').map(Number);
  const days = new Date(y, m, 0).getDate();
  return {
    month,
    start: `${month}-01`,
    end: `${month}-${pad(days)}`,
    days,
  };
}

export function isWeekend(dateString) {
  const day = parseDate(dateString).getDay();
  return day === 0 || day === 6;
}

export function countWeekdays(start, end) {
  if (start > end) return 0;
  let count = 0;
  let cursor = start;
  while (cursor <= end) {
    if (!isWeekend(cursor)) count += 1;
    cursor = addDays(cursor, 1);
  }
  return count;
}

export function eachWeekday(start, end) {
  const days = [];
  let cursor = start;
  while (cursor <= end) {
    if (!isWeekend(cursor)) days.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return days;
}

export function eachDay(start, end) {
  const days = [];
  let cursor = start;
  while (cursor <= end) {
    days.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return days;
}

export function round1(value) {
  return Math.round(value * 10) / 10;
}

export function round2(value) {
  return Math.round(value * 100) / 100;
}
