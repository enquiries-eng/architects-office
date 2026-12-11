// Date helpers. Dates are stored as ISO day strings (YYYY-MM-DD) to avoid time zone drift.

export function parseDay(s) {
  if (!s) return null;
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(Date.UTC(y, m - 1, d));
}

export function fmtDay(date) {
  if (!date) return '';
  return date.toISOString().slice(0, 10);
}

export function today() {
  const n = new Date();
  return fmtDay(new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())));
}

export function addDays(day, n) {
  const d = parseDay(day);
  if (!d) return '';
  d.setUTCDate(d.getUTCDate() + n);
  return fmtDay(d);
}

export function addWeeks(day, n) {
  return addDays(day, Math.round(n * 7));
}

// Calendar months. If the target month is shorter, use its last day (31 Jan + 1 month = 28/29 Feb).
export function addMonths(day, n) {
  const d = parseDay(day);
  if (!d) return '';
  const y = d.getUTCFullYear(), m = d.getUTCMonth(), dd = d.getUTCDate();
  const last = new Date(Date.UTC(y, m + n + 1, 0)).getUTCDate();
  return fmtDay(new Date(Date.UTC(y, m + n, Math.min(dd, last))));
}

// England and Wales bank holidays used for working-day sums. Extend each year.
export const BANK_HOLIDAYS = new Set([
  '2025-01-01', '2025-04-18', '2025-04-21', '2025-05-05', '2025-05-26', '2025-08-25', '2025-12-25', '2025-12-26',
  '2026-01-01', '2026-04-03', '2026-04-06', '2026-05-04', '2026-05-25', '2026-08-31', '2026-12-25', '2026-12-28',
  '2027-01-01', '2027-03-26', '2027-03-29', '2027-05-03', '2027-05-31', '2027-08-30', '2027-12-27', '2027-12-28',
]);

export function isWorkingDay(day) {
  const d = parseDay(day);
  const w = d.getUTCDay();
  return w !== 0 && w !== 6 && !BANK_HOLIDAYS.has(day);
}

export function addWorkingDays(day, n) {
  let cur = day;
  let left = n;
  while (left > 0) {
    cur = addDays(cur, 1);
    if (isWorkingDay(cur)) left--;
  }
  return cur;
}

export function daysBetween(a, b) {
  const da = parseDay(a), db = parseDay(b);
  if (!da || !db) return null;
  return Math.round((db - da) / 86400000);
}

export function niceDay(day) {
  const d = parseDay(day);
  if (!d) return '';
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}
