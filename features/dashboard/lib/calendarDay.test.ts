import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { VIEW_ORDER } from '@/features/keystone/view-order'
import { controller } from '../views/calendarDay'
import { buildWhereClause } from './buildWhereClause'
import { invalidDayFilter, isCalendarDay } from './calendarDay'

const day = controller({ path: 'day', label: 'Day', description: null })
const list = { fields: { day: { viewsIndex: VIEW_ORDER.indexOf('calendarDay') + 1 } } }
beforeEach(() => vi.stubEnv('NEXT_PUBLIC_VIEW_ORDER', JSON.stringify(VIEW_ORDER)))
afterEach(() => { vi.unstubAllEnvs() })

describe('Gregorian calendar days', () => {
  it.each(['2023-02-29', '1900-02-29', '2024-04-31', '2024-01-00', '0000-01-01', '2024-2-9', '2024-02-29Z', '2024-02-29T00:00:00Z', ''])('rejects %j without rollover', value => {
    const field = day.deserialize({ day: value })
    expect(day.validate(field)).toBe(false)
    expect(day.serialize(field)).toEqual({})
    expect(day.filter.Label({ label: 'Is exactly', type: 'equals', value })).toContain('invalid date')
    expect(buildWhereClause(list, { '!day_equals': JSON.stringify(value) })).toBe(invalidDayFilter)
  })

  it('rejects missing, malformed and duplicate comparisons even alongside a valid bound', () => {
    for (const raw of ['null', 'not-json', 'false', '[]', ['null', '"2024-02-29"']]) {
      expect(buildWhereClause(list, { '!day_lt': raw, '!day_gt': '"2024-01-01"' })).toBe(invalidDayFilter)
    }
  })

  it('does not save a cleared comparison as an empty filter', () => {
    for (const type of ['lt', 'gt', 'equals', 'not']) {
      expect(day.filter.validateDay(type, null)).toBe(false)
      expect(day.filter.graphql({ type, value: null })).toBe(invalidDayFilter)
    }
    expect(day.filter.graphql({ type: 'empty', value: null })).toEqual({ day: { equals: null } })
    expect(day.filter.graphql({ type: 'not_empty', value: null })).toEqual({ day: { not: { equals: null } } })
    const field = day.deserialize({ day: null })
    expect(day.validate(field, { isRequired: true })).toBe(false)
    expect(day.validate(field, { isRequired: false })).toBe(true)
    expect(day.serialize(field)).toEqual({ day: null })
  })

  it.each(['2000-02-29', '2024-03-10', '2024-11-03', '2026-12-31'])('round trips %s', value => {
    expect(isCalendarDay(value)).toBe(true)
    expect(day.serialize(day.deserialize({ day: value }))).toEqual({ day: value })
    for (const type of ['lt', 'gt', 'equals', 'not']) {
      const where = buildWhereClause(list, { [`!day_${type}`]: JSON.stringify(value) })
      expect(where).toEqual(day.filter.graphql({ type, value }))
      expect(day.filter.parseGraphQL(where.day)).toEqual([{ type, value }])
    }
  })
})
