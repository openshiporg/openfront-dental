/**
 * Calendar day field view: a date with no time and no zone ("2026-12-25").
 */

'use client'

import React, { useState } from 'react'
import { Input } from '@/components/ui/input'
import { FieldContainer } from '@/components/ui/field-container'
import { FieldLabel } from '@/components/ui/field-label'
import { FieldDescription } from '@/components/ui/field-description'
import { dayPredicate, isCalendarDay, validDayFilter } from '../../lib/calendarDay'
import { entriesTyped } from '../../lib/entriesTyped'

type Value =
  | { kind: 'create'; value: string | null }
  | { kind: 'update'; initial: string | null; value: string | null }

interface CalendarDayFieldProps {
  field: { path: string; label: string; description?: string }
  value: Value
  onChange?: (value: Value) => void
  autoFocus?: boolean
  forceValidation?: boolean
  isRequired?: boolean
}

interface CellProps {
  item: Record<string, any>
  field: any
}

/** "2026-12-25" reads as "Dec 25, 2026" wherever the reader is: the day is never shifted by a time zone. */
function formatDay(value: unknown): string | null {
  if (value == null) return null
  if (!isCalendarDay(value)) return 'Invalid date'
  const date = new Date(`${value}T00:00:00Z`)
  return date.toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric' })
}

function validate_(value: Value, isRequired: boolean, label: string): string | undefined {
  if (value.value !== null && !isCalendarDay(value.value)) return `${label} must be a valid date`
  if (isRequired && value.value === null) return `${label} is required`
}

export function Field({ field, value, onChange, autoFocus, forceValidation, isRequired = false }: CalendarDayFieldProps) {
  const [isDirty, setDirty] = useState(false)
  const errorMessage = (forceValidation || isDirty) && validate_(value, isRequired, field.label)

  return (
    <FieldContainer>
      <FieldLabel htmlFor={`field-${field.path}`}>{field.label}</FieldLabel>
      {field.description && <FieldDescription>{field.description}</FieldDescription>}
      {onChange ? (
        <Input
          id={`field-${field.path}`}
          type="date"
          autoFocus={autoFocus}
          required={isRequired}
          value={isCalendarDay(value.value) ? value.value : ''}
          onBlur={() => setDirty(true)}
          onChange={e => onChange({ ...value, value: e.target.value || null })}
          className={errorMessage ? 'border-red-500 shadow-xs' : 'shadow-xs'}
        />
      ) : (
        <div id={`field-${field.path}`} className="text-sm">
          {formatDay(value.value) ?? <span className="text-muted-foreground">Not set</span>}
        </div>
      )}
      {errorMessage && (
        <p className="text-sm text-red-600" role="alert">{errorMessage}</p>
      )}
    </FieldContainer>
  )
}

export function Cell({ item, field }: CellProps) {
  const text = formatDay(item[field.path])
  return <span className="text-sm">{text ?? <span className="text-muted-foreground">—</span>}</span>
}

export function CardValue({ item, field }: CellProps) {
  return (
    <div>
      <div className="text-sm font-medium">{field.label}</div>
      <div className="text-sm text-muted-foreground">{formatDay(item[field.path]) ?? '—'}</div>
    </div>
  )
}

export function controller(config: { path: string; label: string; description: string | null; fieldMeta?: { isRequired?: boolean } }) {
  return {
    path: config.path,
    label: config.label,
    description: config.description,
    graphqlSelection: config.path,
    fieldMeta: config.fieldMeta,
    defaultValue: { kind: 'create', value: null } as Value,
    deserialize: (data: any): Value => ({ kind: 'update', initial: data[config.path] ?? null, value: data[config.path] ?? null }),
    serialize: (value: Value) => value.value === null || isCalendarDay(value.value) ? { [config.path]: value.value } : {},
    validate: (value: Value, opts?: { isRequired: boolean }) =>
      validate_(value, opts?.isRequired ?? Boolean(config.fieldMeta?.isRequired), config.label) === undefined,
    filter: {
      validateDay: validDayFilter,
      Filter: ({ value, onChange, type, autoFocus }: any) => {
        if (type === 'empty' || type === 'not_empty') return null
        return <Input type="date" required autoFocus={autoFocus} value={isCalendarDay(value) ? value : ''} onChange={e => onChange(e.target.value || null)} />
      },
      graphql: ({ type, value }: { type: string; value: unknown }) => dayPredicate(config.path, type, value),
      parseGraphQL: (value: any) => {
        return entriesTyped(value).flatMap(([type, value]: any) => {
          if (type === 'equals' && value === null) return [{ type: 'empty', value: null }]
          if (type === 'equals' && isCalendarDay(value)) return [{ type: 'equals', value }]
          if (type === 'not') {
            if (value?.equals === null) return [{ type: 'not_empty', value: null }]
            if (!isCalendarDay(value?.equals)) return []
            return [{ type: 'not', value: value.equals }]
          }
          if ((type === 'gt' || type === 'lt') && isCalendarDay(value)) return [{ type, value }]
          return []
        })
      },
      Label: ({ label, type, value }: { label: string; type: string; value: string }) => {
        if (!validDayFilter(type, value)) return 'invalid date filter'
        if (type === 'empty' || type === 'not_empty') return label.toLowerCase()
        return `${label.toLowerCase()} ${formatDay(value)}`
      },
      types: {
        equals: { label: 'Is exactly', initialValue: null },
        not: { label: 'Is not exactly', initialValue: null },
        lt: { label: 'Is before', initialValue: null },
        gt: { label: 'Is after', initialValue: null },
        empty: { label: 'Is empty', initialValue: null },
        not_empty: { label: 'Is not empty', initialValue: null },
      } as any,
    } as any,
  }
}

Cell.supportsLinkTo = false
