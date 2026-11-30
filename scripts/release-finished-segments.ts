/*
 * Idempotent repair: a visit that is over (completed, cancelled, broken, rescheduled) no longer holds its chair or
 * provider time. Completing a visit did not switch its time segments off before 2026-11-30, so the database still
 * refused new bookings in time that the schedule showed as free. Only the isActive flag changes; nothing is removed.
 */
import { PrismaClient } from '@prisma/client'
import { ACTIVE_APPOINTMENT_STATUSES } from '../features/keystone/models/scheduling'

async function main() {
  const prisma = new PrismaClient()
  try {
    const r = await prisma.appointmentSegment.updateMany({ where: { isActive: true, appointment: { status: { notIn: [...ACTIVE_APPOINTMENT_STATUSES] } } }, data: { isActive: false } })
    console.info('finished-visit segments released: ' + r.count)
  } finally { await prisma.$disconnect() }
}
main().catch(error => { console.error('segment release failed:', error?.message ?? error); process.exit(1) })
