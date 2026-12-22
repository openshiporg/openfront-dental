import Link from 'next/link';
import { q, practiceTimeZone } from '../../lib/server';
import { when, label, calendarDate, chartLabel} from '../../lib/format';
import { Page, Section, Row, Empty, Meta, Tabs, TitleLine, ShowMore } from '../../components/ui';
import { ActionButton } from '../../components/ActionButton';
import { CommandForm } from '../../components/CommandForm';

const PATHS = ['/dashboard/platform/schedule/booking-requests'];

/**
 * Online booking inbox (SCHEMA §16). Each request already holds a real appointment (the public API
 * books through the same slot checks). The desk reviews it: keep it, attach it to an existing
 * patient (a merge proposal for a second person to approve), or reject it as spam, which withdraws
 * the visit and archives the empty prospect.
 */
export default async function BookingRequestsPage({ searchParams }: { searchParams?: Promise<{ view?: string }> }) {
  const view = (await searchParams)?.view === 'reviewed' ? 'reviewed' : 'open';
  const where = view === 'open' ? '{ reviewedAt: { equals: null } }' : '{ reviewedAt: { not: { equals: null } } }';
  const [data, tz] = await Promise.all([
    q<any>(`{
      publicBookingRequests(where: ${where}, orderBy: { createdAt: desc }, take: 100) {
        id publicRef status matchStatus matchEvidence version createdAt reviewedAt reviewNote contact captchaScore
        location { code } reviewedBy { name }
        patientMatch { id chartNumber status }
        appointment { id ref status startsAt type { name } }
      }
      open: publicBookingRequestsCount(where: { reviewedAt: { equals: null } })
      reviewed: publicBookingRequestsCount(where: { reviewedAt: { not: { equals: null } } })
    }`),
    practiceTimeZone(),
  ]);
  return (
    <Page title="Booking requests" crumbs={[{ label: 'Schedule', href: '/dashboard/platform/schedule' }]}>
      <Tabs active={view} items={[
        { key: 'open', label: 'To review', href: '/dashboard/platform/schedule/booking-requests', count: data.open },
        { key: 'reviewed', label: 'Reviewed', href: '/dashboard/platform/schedule/booking-requests?view=reviewed', count: data.reviewed },
      ]} />
      <Section title={view === 'open' ? 'Booked online, waiting for review' : 'Reviewed'}>
        <ShowMore first={5}>{data.publicBookingRequests.length ? data.publicBookingRequests.map((r: any) => {
          const c = r.contact ?? {};
          // The chart the booking already landed on is not a "possible" other patient; offering to merge it with itself is noise.
          const candidates = ((r.matchEvidence?.candidates ?? []) as { chartNumber: string; evidence: string[]; score: number }[]).filter((x) => x.chartNumber !== r.patientMatch?.chartNumber);
          return (
            <Row key={r.id}>
              <div className="min-w-0 flex-1 basis-64 space-y-1">
                <TitleLine status={r.status}>
                  <span className="font-medium">{c.firstName} {c.lastName}</span>
                  <span className="font-mono text-xs text-muted-foreground">{r.publicRef}</span>
                </TitleLine>
                <div className={r.matchStatus === 'possible_duplicate' ? 'text-sm text-amber-800' : 'text-sm text-muted-foreground'}>{r.matchStatus === 'new_patient' ? 'New patient' : r.matchStatus === 'matched' ? 'Matched an existing patient' : 'Possible existing patient'}</div>
                <Meta>{r.location?.code} · {r.appointment?.type?.name ?? 'Visit'} · {r.appointment ? when(r.appointment.startsAt, tz, 'dayTime') : 'no visit'} · sent {when(r.createdAt, tz)}</Meta>
                <div><Meta>{[c.email, c.phone, c.dateOfBirth ? `born ${calendarDate(c.dateOfBirth, 'date')}` : ''].filter(Boolean).join(' · ')}</Meta></div>
                {r.patientMatch ? <div className="flex flex-wrap items-center gap-x-1"><Link className="inline-flex min-h-11 items-center text-sm underline underline-offset-2 md:min-h-0" href={`/dashboard/platform/patients/${r.patientMatch.id}`}>Booked on {chartLabel(r.patientMatch.chartNumber)} ({label(r.patientMatch.status)})</Link>{r.appointment ? <> · <Link className="inline-flex min-h-11 items-center text-sm underline underline-offset-2 md:min-h-0" href={`/dashboard/platform/schedule?date=${r.appointment.startsAt.slice(0, 10)}&appt=${r.appointment.id}`}>{r.appointment.ref} ({label(r.appointment.status)})</Link></> : null}</div> : null}
                {candidates.length ? <div className="text-sm text-amber-800">Possible existing patient: {candidates.map((x) => `${chartLabel(x.chartNumber)} (${x.evidence.map(label).join(', ')})`).join('; ')}</div> : null}
                {r.reviewedAt ? <Meta>Reviewed by {r.reviewedBy?.name ?? 'staff'} · {when(r.reviewedAt, tz)}{r.reviewNote ? ` · ${r.reviewNote}` : ''}</Meta> : null}
              </div>
              <div className="flex min-w-0 flex-col gap-2 sm:items-end">
                {!r.reviewedAt ? (
                  <div className="flex flex-wrap gap-2 sm:justify-end">
                    <ActionButton op="reviewBookingRequest" vars={{ requestId: r.id, decision: 'accept', expectedVersion: r.version }} paths={PATHS}>{r.matchStatus === 'possible_duplicate' ? 'Different person: keep' : 'Keep'}</ActionButton>
                    <ActionButton op="reviewBookingRequest" vars={{ requestId: r.id, decision: 'reject_spam', expectedVersion: r.version }} answerField="note" ask="Why is this spam? The visit will be withdrawn." paths={PATHS}>Reject as spam</ActionButton>
                  </div>
                ) : null}
                {!r.reviewedAt && candidates.length ? (
                  <details className="text-sm"><summary className="inline-flex min-h-11 cursor-pointer items-center font-medium md:min-h-0">Same person as an existing chart?</summary>
                  <CommandForm op="reviewBookingRequest" submitLabel="Same person: propose merge" columns={1} paths={PATHS} fixed={{ requestId: r.id, decision: 'link', expectedVersion: r.version }}
                    fields={[{ name: 'existingPatientId', label: 'Existing chart', kind: 'select', options: candidates.map((x) => ({ value: `chart:${chartLabel(x.chartNumber)}`, label: chartLabel(x.chartNumber) })) }]} />
                  </details>
                ) : null}
              </div>
            </Row>
          );
        }) : <Empty>{view === 'open' ? 'No online bookings to review.' : 'Nothing reviewed yet.'}</Empty>}</ShowMore>
      </Section>
      <p className="text-xs text-muted-foreground">Every request here already holds its time on the schedule. Keep it, or reject it to free the time.</p>
    </Page>
  );
}
