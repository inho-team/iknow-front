const ranges = ['24h', '7d', '30d', '90d', '12m', 'ytd', 'all', 'custom'] as const;
export type RangeValue = { range: (typeof ranges)[number]; from?: string; to?: string };
export function validDate(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(day + 'T00:00:00Z');
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === day;
}
export function parseDateRange(
  q: URLSearchParams,
  defaultPreset: Exclude<RangeValue['range'], 'custom'> = '30d',
  min = '0001-01-01',
  max = '9999-12-31'
): RangeValue {
  const range = ranges.find((r) => r === q.get('range')) ?? defaultPreset;
  if (range !== 'custom') return { range };
  const from = q.get('from') ?? '',
    to = q.get('to') ?? '';
  if (!validDate(from) || !validDate(to) || from > to) return { range: defaultPreset };
  const clamp = (d: string) => (d < min ? min : d > max ? max : d);
  return { range, from: clamp(from), to: clamp(to) };
}
export function dateRangeToSearchParams(value: RangeValue, base = new URLSearchParams()) {
  const q = new URLSearchParams(base);
  q.delete('cursor');
  q.delete('from');
  q.delete('to');
  q.set('range', value.range);
  if (value.range === 'custom' && value.from && value.to) {
    q.set('from', value.from);
    q.set('to', value.to);
  }
  return q;
}
export function isCanonicalDateRange(q: URLSearchParams) {
  const normalized = dateRangeToSearchParams(parseDateRange(q));
  return ['range', 'from', 'to'].every((k) => q.getAll(k).length <= 1 && q.get(k) === normalized.get(k));
}
export function describeDateRange(v: RangeValue) {
  return v.range === 'custom' ? v.from + ' – ' + v.to : v.range;
}
export function resolveDateRangeBounds(v: RangeValue, now: Date, timeZone = 'Asia/Seoul') {
  if (v.range === 'all' || v.range === 'custom') return { from: v.from, to: v.to };
  const to = new Intl.DateTimeFormat('sv-SE', { timeZone }).format(now);
  const start = new Date(to + 'T00:00:00Z');
  if (v.range === 'ytd') start.setUTCMonth(0, 1);
  else if (v.range === '12m') {
    start.setUTCFullYear(start.getUTCFullYear() - 1);
    start.setUTCDate(start.getUTCDate() + 1);
  } else if (v.range === '24h')
    return { from: new Date(now.getTime() - 86400000).toISOString(), to: now.toISOString() };
  else start.setUTCDate(start.getUTCDate() - Number.parseInt(v.range, 10) + 1);
  return { from: start.toISOString().slice(0, 10), to };
}
