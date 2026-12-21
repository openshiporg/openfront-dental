/** A business-rule failure with a stable code. Messages reach the caller; database detail never does. */
export class DomainError extends Error {
  readonly code: string
  readonly details: Record<string, unknown>
  constructor(code: string, message: string, details: Record<string, unknown> = {}) {
    super(message)
    this.name = 'DomainError'
    this.code = code
    this.details = details
  }
}

export const isDomainError = (error: unknown): error is DomainError => error instanceof DomainError

export { Codes } from '../../../lib/errorCodes'
