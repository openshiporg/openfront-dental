/** CalendarDay is a Gregorian date, never a timestamp or a local midnight. */
export function isCalendarDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function validDayFilter(type: string, value: unknown) {
  if (type === 'empty' || type === 'not_empty') return value === null
  return ['equals', 'not', 'lt', 'gt'].includes(type) && isCalendarDay(value)
}

// Fail closed even if a caller misses the invalid-filter check. List screens
// detect this result before fetching and keep the filter available for removal.
export const invalidDayFilter = { OR: [] }

export function dayPredicate(path: string, type: string, value: unknown): Record<string, any> {
  if (!validDayFilter(type, value)) return invalidDayFilter
  if (type === 'empty') return { [path]: { equals: null } }
  if (type === 'not_empty') return { [path]: { not: { equals: null } } }
  if (type === 'not') return { [path]: { not: { equals: value } } }
  return { [path]: { [type]: value } }
}
