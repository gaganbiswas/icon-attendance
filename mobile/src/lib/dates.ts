// Calendar dates travel as 'YYYY-MM-DD'. Arithmetic is done in UTC so the phone's timezone never shifts them.
const utc = (date: string) => new Date(`${date}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const todayIn = (timezone: string) => {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
};
export const weekday = (date: string) => utc(date).getUTCDay();
export function addMonths(month: string, n: number) {
  const [y, m] = month.split('-').map(Number);
  return iso(new Date(Date.UTC(y, m - 1 + n, 1))).slice(0, 7);
}
export function monthDates(month: string) {
  const [y, m] = month.split('-').map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
}
const format = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(utc(date));
export const monthLabel = (month: string) => format(`${month}-01`, { month: 'long', year: 'numeric' });
export const dateLabel = (date: string) => format(date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
export const longDate = (date: string) => format(date, { weekday: 'long', day: 'numeric', month: 'long' });
export const shortDate = (date: string) => format(date, { day: 'numeric', month: 'short' });

/** '18:30' -> '6:30 PM' */
export function clock(time: string | null) {
  if (!time) return '–';
  const [h, m] = time.split(':');
  return `${Number(h) % 12 || 12}:${m} ${Number(h) < 12 ? 'AM' : 'PM'}`;
}
export const duration = (minutes: number) => `${Math.floor(minutes / 60)}h ${String(Math.floor(minutes % 60)).padStart(2, '0')}m`;
export const weekOffLabel = (days: number[]) => (days.length ? days.map((d) => WEEKDAYS[d]).join(', ') : 'None');
