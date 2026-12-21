import type { SiteLocation } from './api'

// Keep an office extension out of the dialed subscriber number (RFC 3966).
export function officePhoneHref(phone?: string) {
  const text = phone?.trim() ?? ''
  const extension = /(?:;ext=|ext(?:ension)?\.?|x)\s*(\d+)$/i.exec(text)
  const number = (extension ? text.slice(0, extension.index) : text).replace(/[\s().-]/g, '')
  if (!/^\+?\d+$/.test(number)) return null
  return 'tel:' + number + (extension ? ';ext=' + extension[1] : '')
}

// A published location may have a postal code and state but no city.
export function directoryAddress(address: SiteLocation['address']) {
  const clean = (part?: string) => String(part ?? '').trim()
  const region = [address?.state, address?.postal].map(clean).filter(Boolean).join(' ')
  return [address?.line1, address?.line2, address?.city, region].map(clean).filter(Boolean).join(', ')
}
