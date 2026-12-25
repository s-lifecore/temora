const WEEK = ["日", "月", "火", "水", "木", "金", "土"];
const pad = (n: number) => String(n).padStart(2, "0");

export function formatDateTime(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}(${WEEK[d.getDay()]}) ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function toLocalInput(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function nextHour(ms: number, hoursAhead: number): number {
  const d = new Date(ms + hoursAhead * 3_600_000);
  d.setMinutes(0, 0, 0);
  return d.getTime();
}

const DAY = 86_400_000;
const JST = 9 * 3_600_000;

export const jstDay = (t = Date.now()) => new Date(t + JST).toISOString().slice(0, 10);

export const jstDayStart = (t = Date.now()) => t - ((t + JST) % DAY);

export const untilNextJstDay = (t = Date.now()) => DAY - ((t + JST) % DAY);

export const daysUntil = (last: string, n: number) =>
  Array.from({ length: n }, (_, i) => new Date(Date.parse(last) - (n - 1 - i) * DAY).toISOString().slice(0, 10));
