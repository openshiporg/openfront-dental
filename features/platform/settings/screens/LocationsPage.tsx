import Link from 'next/link';
import { q } from '../../lib/server';
import { money, label, title, calendarDate, zoneLabel } from '../../lib/format';
import { officeName } from '../../lib/format';
import { Page, Section, Row, Empty, Meta, Status, Tabs, TitleLine, ShowMore } from '../../components/ui';
import { ActionButton } from '../../components/ActionButton';
import { CommandForm } from '../../components/CommandForm';
import { holdsAny } from '../../lib/server';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Locations, operatories, appointment types and schedule templates. Templates are drafted as data
 * (the Keystone admin edits blocks) and published here: publishing ends the previous template and
 * lists booked visits that fall outside the new blocks for the office manager to move.
 */
export default async function LocationsPage({ searchParams }: { searchParams?: Promise<{ loc?: string }> }) {
  const sp = (await searchParams) ?? {};
  const meta = await q<any>(`{
    locations(orderBy: { code: asc }) { id code name timeZone phone isActive address jurisdiction { label } }
    appointmentTypes(orderBy: { name: asc }) { id code name publicName category defaultPattern defaultDurationUnits defaultProductionMinor onlineBookable newPatientOnly requiresDentistOnSite colour isActive }
    practiceSettings { scheduleUnitMinutes }
  }`);
  const voice = await q<any>(`{ voiceConnections }`).catch(() => ({ voiceConnections: { lines: [] } }));
  const location = meta.locations.find((l: any) => l.id === sp.loc) ?? meta.locations[0];
  if (!location) return <Page title="Locations & operatories"><Empty>No locations yet.</Empty></Page>;
  const data = await q<any>(`query Loc($loc: ID!) {
    operatories(where: { location: { id: { equals: $loc } } }, orderBy: { sortOrder: asc }) { id code name kind isActive }
    scheduleTemplates(where: { location: { id: { equals: $loc } } }, orderBy: { effectiveFrom: desc }) {
      id name status version effectiveFrom effectiveTo publishedAt
      blocks(orderBy: [{ weekday: asc }, { startLocal: asc }]) { id weekday startLocal endLocal label onlineBookable operatory { code } provider { abbreviation } allowedTypesCount }
    }
    closureDays(where: { OR: [{ location: { id: { equals: $loc } } }, { location: null }] }, orderBy: { date: asc }) { id date reason isHalfDay startLocal endLocal location { code } }
    onlineBookingPolicies(where: { location: { id: { equals: $loc } } }) { id isActive newPatientAllowed leadTimeHours horizonDays holdMinutes appointmentTypes { name } }
  }`, { loc: location.id });
  const unit = meta.practiceSettings?.scheduleUnitMinutes ?? 10;
  const path = ['/dashboard/platform/settings/locations'];
  const canConnect = await holdsAny(['canManageAdapters']);
  const line = ((voice.voiceConnections?.lines ?? []) as any[]).find((l) => l.locationId === location.id);
  return (
    <Page title="Locations & operatories" crumbs={[{ label: 'Practice settings', href: '/dashboard/platform/settings' }]}>
      <Tabs active={location.id} items={meta.locations.map((l: any) => ({ key: l.id, label: officeName(l), href: `/dashboard/platform/settings/locations?loc=${l.id}` }))} />
      <Section title={location.name}>
        <Row><span>Time zone</span><Meta>{zoneLabel(location.timeZone)}</Meta></Row>
        <Row><span>Jurisdiction pack</span><Meta>{location.jurisdiction?.label ?? 'Generic (strict defaults)'}</Meta></Row>
        <Row><span>Address</span><Meta>{location.address ? [location.address.line1, location.address.city, location.address.state, location.address.postal].filter(Boolean).join(', ') : '—'}</Meta></Row>
        <Row><span>Phone</span><Meta>{location.phone || '—'}</Meta></Row>
      </Section>
      <div className="grid min-w-0 gap-6 lg:grid-cols-2">
        <Section title="Operatories">
          <ShowMore first={6}>{data.operatories.length ? data.operatories.map((o: any) => (
            <Row key={o.id}><TitleLine status={o.isActive ? 'active' : 'archived'}><span><span className="font-medium">{o.code}</span> {o.name}</span></TitleLine><Meta>{title(o.kind)}</Meta></Row>
          )) : <Empty>No chairs yet.</Empty>}</ShowMore>
        </Section>
        <Section title="Closures">
          {data.closureDays.length ? data.closureDays.map((c: any) => (
            <Row key={c.id}><span>{calendarDate(String(c.date))} · {c.reason}</span><Meta>{c.isHalfDay ? `${c.startLocal}–${c.endLocal}` : 'All day'}{c.location ? '' : ' · all locations'}</Meta></Row>
          )) : <Empty>No closures scheduled.</Empty>}
        </Section>
      </div>
      <Section title="Schedule templates">
        <ShowMore first={3}>{data.scheduleTemplates.length ? data.scheduleTemplates.map((t: any) => (
          <div key={t.id} className="space-y-2 border-b py-3 last:border-b-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0"><TitleLine status={t.status}><span className="font-medium">{t.name}</span></TitleLine><Meta>from {calendarDate(t.effectiveFrom)}{t.effectiveTo ? ` to ${calendarDate(t.effectiveTo)}` : ''} · {t.blocks.length} blocks</Meta></div>
              <span className="flex items-center gap-2">
                {t.status === 'draft' ? <ActionButton op="publishScheduleTemplate" vars={{ templateId: t.id, expectedVersion: t.version }} confirm="Publish this template? The current one ends the day before it starts." paths={path}>Publish</ActionButton> : null}
              </span>
            </div>
            {/* The weekly blocks fold away: a published template is long and is read rarely; a draft opens so it can be checked before publishing. */}
            <details open={t.status === 'draft'} className="group">
            <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium md:min-h-0">{t.blocks.length} weekly {t.blocks.length === 1 ? 'block' : 'blocks'}</summary>
            <div className="max-w-full overflow-x-auto">
              <table className="w-full min-w-[34rem] text-xs">
                <thead><tr className="text-left font-medium text-muted-foreground"><th className="py-1">Day</th><th>Chair</th><th>Hours</th><th>Provider</th><th>Block</th><th>Types</th><th>Online</th></tr></thead>
                <tbody>
                  {t.blocks.map((b: any) => (
                    <tr key={b.id} className="border-t"><td className="py-1">{DAYS[b.weekday]}</td><td>{b.operatory?.code}</td><td>{b.startLocal}–{b.endLocal}</td><td>{b.provider?.abbreviation}</td><td>{b.label}</td><td>{b.allowedTypesCount || 'any'}</td><td>{b.onlineBookable ? 'yes' : ''}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            </details>
          </div>
        )) : <Empty>No templates. Draft one in the admin (Schedule templates) and publish it here.</Empty>}</ShowMore>
      </Section>
      <Section title="Appointment types">
        <ShowMore first={6}>{meta.appointmentTypes.map((t: any) => {
          const pattern = (Array.isArray(t.defaultPattern) ? t.defaultPattern : []) as { role: string; units: number }[];
          return (
            <Row key={t.id}>
              <div className="min-w-0 flex-1 basis-64">
                <div className="flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: t.colour }} /><span className="font-medium">{t.name}</span></div>
                <Meta>{pattern.map((u) => `${title(u.role)} ${u.units * unit} min`).join(' → ')} · {t.defaultDurationUnits * unit} min · est. {money(t.defaultProductionMinor)}</Meta>
              </div>
              <Meta>{[t.onlineBookable ? `online as “${t.publicName || t.name}”` : '', t.newPatientOnly ? 'new patients' : '', t.requiresDentistOnSite ? 'dentist on site' : ''].filter(Boolean).join(' · ')}</Meta>
            </Row>
          );
        })}</ShowMore>
      </Section>
      <Section title="Online booking">
        {data.onlineBookingPolicies.length ? data.onlineBookingPolicies.map((p: any) => (
          <div key={p.id} className="space-y-1 text-sm">
            <Row><span>Status</span><Status value={p.isActive ? 'active' : 'paused'} /></Row>
            <Row><span>New patients online</span><Meta>{p.newPatientAllowed ? 'Yes' : 'No'}</Meta></Row>
            <Row><span>Lead time · horizon · hold</span><Meta>{p.leadTimeHours}h · {p.horizonDays} days · {p.holdMinutes} min</Meta></Row>
            <Row><span>Bookable types</span><Meta>{p.appointmentTypes.map((t: any) => t.name).join(', ')}</Meta></Row>
          </div>
        )) : <Empty>Online booking is off for this location.</Empty>}
        <p className="text-xs text-muted-foreground">These rules decide which times patients see on the booking page. See <Link className="inline-flex min-h-11 min-w-11 items-center md:min-h-0 md:min-w-0 underline" href="/dashboard/platform/schedule/booking-requests">booking requests</Link>.</p>
      </Section>
      <Section title="Phone and voice">
        {line ? (
          <>
            <Row><span>Phone number</span><Meta>{line.phoneNumber} · Twilio · calls to this number reach the voice receptionist when voice is on</Meta></Row>
            {canConnect ? (
              <details><summary className="inline-flex min-h-11 items-center md:min-h-0 cursor-pointer text-sm font-medium">Disconnect this number</summary>
                <div className="pt-2"><CommandForm op="disconnectPhoneNumber" submitLabel="Disconnect" paths={path} columns={1} fixed={{ locationId: location.id }} fields={[
                  { name: 'reason', label: 'Why', kind: 'text', required: true },
                ]} /></div>
              </details>
            ) : null}
          </>
        ) : <p className="text-sm">No phone number connected. Voice needs one; until then calls can be logged by hand.</p>}
        {canConnect ? (
          <details open={!line}><summary className="inline-flex min-h-11 items-center md:min-h-0 cursor-pointer text-sm font-medium">{line ? 'Connect a different number' : 'Connect a phone number'}</summary>
            <div className="space-y-2 pt-2">
              <p className="text-xs text-muted-foreground">Uses the practice&apos;s own Twilio account. Twilio is asked to confirm the account and the number, and the number is pointed at this app, before anything is saved. The auth token is stored encrypted and is never shown again. Calls carry patient information, so sign Twilio&apos;s business associate agreement (BAA) first.</p>
              <CommandForm op="connectPhoneNumber" submitLabel="Connect number" paths={path} columns={2} fixed={{ locationId: location.id }} fields={[
                { name: 'accountSid', label: 'Twilio Account SID', kind: 'text', required: true, placeholder: 'AC…' },
                { name: 'authToken', label: 'Twilio Auth Token', kind: 'password', required: true },
                { name: 'phoneNumber', label: 'Twilio phone number', kind: 'tel', required: true, placeholder: '+18135550100' },
                { name: 'baaSignedOn', label: 'Date the Twilio BAA was signed', kind: 'date', required: true },
              ]} />
            </div>
          </details>
        ) : <p className="text-xs text-muted-foreground">Only someone who manages integrations can connect a number.</p>}
        <p className="text-xs text-muted-foreground">The voice receptionist is off until the owner turns it on, office by office. See <Link className="inline-flex min-h-11 min-w-11 items-center md:min-h-0 md:min-w-0 underline" href="/dashboard/platform/calls">calls</Link>.</p>
      </Section>
    </Page>
  );
}
