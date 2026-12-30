const pad = (value) => String(value).padStart(2, '0');

export function todayISO() {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function currentMonthISO() {
  return todayISO().slice(0, 7);
}

export function parseLocalDateTime(value) {
  if (!value) return null;
  const date = new Date(String(value).replace(' ', 'T'));
  return Number.isNaN(date.getTime()) ? null : date;
}

export function parseLocalDate(value) {
  if (!value) return null;
  const [year, month, day] = String(value).split('-').map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
}

export function formatTime(value) {
  const date = parseLocalDateTime(value);
  if (!date) return '—';
  return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
}

export function formatDateLong(dateString) {
  const date = parseLocalDate(dateString);
  if (!date) return '—';
  return date.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

export function formatDateShort(dateString, includeYear = false) {
  const date = parseLocalDate(dateString);
  if (!date) return '—';
  const options = { day: 'numeric', month: 'short' };
  if (includeYear) options.year = 'numeric';
  return date.toLocaleDateString('en-US', options);
}

export function formatDateRange(start, end) {
  if (!start || !end) return '—';
  if (start === end) return formatDateShort(start, true);
  const startDate = parseLocalDate(start);
  const endDate = parseLocalDate(end);
  const sameYear = startDate.getFullYear() === endDate.getFullYear();
  return `${formatDateShort(start, !sameYear)} – ${formatDateShort(end, true)}`;
}

export function formatDay(dateString) {
  const date = parseLocalDate(dateString);
  if (!date) return '—';
  return date.toLocaleDateString('en-US', { weekday: 'short' });
}

export function formatDateTime(value) {
  const date = parseLocalDateTime(value);
  if (!date) return '—';
  return date.toLocaleString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function monthLabel(month) {
  if (!month) return '';
  const [year, monthNumber] = month.split('-').map(Number);
  return new Date(year, monthNumber - 1, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

export function formatMinutes(minutes) {
  if (minutes === null || minutes === undefined) return '—';
  const total = Math.max(0, Math.round(Number(minutes)));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours === 0) return `${rest}m`;
  return `${hours}h ${pad(rest)}m`;
}

export function formatHours(minutes) {
  if (minutes === null || minutes === undefined) return '—';
  return `${(Math.max(0, Number(minutes)) / 60).toFixed(1)}h`;
}

export function formatHoursMinutes(totalMinutes) {
  const total = Math.max(0, Math.floor(totalMinutes));
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return `${hours}h ${pad(minutes)}m`;
}

export function initials(name = '') {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

export function countWeekdays(start, end) {
  if (!start || !end || start > end) return 0;
  let count = 0;
  const cursor = parseLocalDate(start);
  const last = parseLocalDate(end);
  while (cursor <= last) {
    const day = cursor.getDay();
    if (day !== 0 && day !== 6) count += 1;
    cursor.setDate(cursor.getDate() + 1);
  }
  return count;
}

export function todayLong() {
  return new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function shortToday() {
  return new Date().toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}
