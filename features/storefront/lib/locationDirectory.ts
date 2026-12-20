import type { SiteLocation } from './api'

// A published location may have a postal code and state but no city.
export function directoryAddress(address: SiteLocation['address']) {
  const clean = (part?: string) => String(part ?? '').trim()
  const region = [address?.state, address?.postal].map(clean).filter(Boolean).join(' ')
  return [address?.line1, address?.line2, address?.city, region].map(clean).filter(Boolean).join(', ')
}
