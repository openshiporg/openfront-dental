import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { VIEW_ORDER } from '@/features/keystone/view-order'
import { fieldTypes } from '@/features/dashboard/views/registry'
import { enhanceFields } from './enhanceFields'

// viewsIndex 0 is "id"; VIEW_ORDER fills 1..n (getFieldTypeFromViewsIndex). The calendarDay slot is
// whatever the generator wrote for Keystone's calendarDay views, the same index the admin meta sends.
const calendarDayIndex = () => {
  const slot = VIEW_ORDER.findIndex((type) => type === 'calendarDay' || type.includes('/calendarDay/'))
  expect(slot).toBeGreaterThanOrEqual(0)
  return slot + 1
}

// Vitest's require() can't resolve the '@/' alias that Next bundles for getFieldTypeFromViewsIndex,
// so hand it the same generated VIEW_ORDER through its documented env fallback.
beforeEach(() => vi.stubEnv('NEXT_PUBLIC_VIEW_ORDER', JSON.stringify(VIEW_ORDER)))
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe('dashboard field views', () => {
  it('every generated view type has a registered implementation', () => {
    const missing = VIEW_ORDER.filter((type) => !fieldTypes[type])
    expect(missing).toEqual([])
  })

  // Patient.dateOfBirth, Claim.dateOfService and Appointment.localDate are calendarDay fields,
  // shown on the first load of /dashboard/patients, /claims and /appointments.
  it.each([
    ['Patient', 'dateOfBirth', true],
    ['Claim', 'dateOfService', false],
    ['Appointment', 'localDate', false],
  ])('enhances %s.%s (calendarDay) without an error', (listKey, path, isRequired) => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const enhanced = enhanceFields(
      {
        [path]: {
          path,
          label: path,
          description: null,
          viewsIndex: calendarDayIndex(),
          customViewsIndex: null,
          fieldMeta: isRequired ? { isRequired: true } : null,
          listView: { fieldMode: 'read' },
        },
      },
      listKey,
    )
    expect(errors).not.toHaveBeenCalled()
    const field = enhanced[path]
    expect(field).toBeDefined()
    expect(field.controller.graphqlSelection).toBe(path)
    expect(field.controller.deserialize({ [path]: '1987-03-14' })).toEqual({
      kind: 'update',
      initial: '1987-03-14',
      value: '1987-03-14',
    })
    expect(field.controller.serialize({ kind: 'update', initial: null, value: '2026-12-25' })).toEqual({ [path]: '2026-12-25' })
    expect(field.controller.filter.graphql({ type: 'lt', value: '2026-01-01' })).toEqual({ [path]: { lt: '2026-01-01' } })
  })
})
