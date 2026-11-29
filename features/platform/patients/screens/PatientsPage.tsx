import Link from 'next/link';
import { myOffices, q } from '../../lib/server';
import { calendarDate, label, title, languageName, chartLabel, officeName } from '../../lib/format';
import { Page, Section, Row, Empty, Meta, Tabs, TitleLine } from '../../components/ui';
import { NewPatientForm } from '../components/NewPatientForm';

const PAGE = 50;

/** A typed date of birth: 03/14/1988, 3/14/1988 or 1988-03-14 → "1988-03-14". */
function birthDate(text: string) {
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (us) return `${us[3]}-${us[1].padStart(2, '0')}-${us[2].padStart(2, '0')}`;
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null;
}
const STATUSES = ['active', 'prospect', 'inactive', 'archived', 'deceased'];

/**
 * Patients: search by name, chart number, date of birth or phone/email; filter by
 * status. Results come from the signed-in session, so a desk user sees only patients of their
 * locations, and names only with the demographics tier.
 */
export default async function PatientsPage({ searchParams }: { searchParams?: Promise<{ q?: string; status?: string; page?: string; new?: string }> }) {
  const sp = (await searchParams) ?? {};
  const term = String(sp.q ?? '').trim().slice(0, 80);
  // A search looks through every patient, whatever their status; the tabs then narrow it. Without a search the list opens on Active.
  const status = STATUSES.includes(String(sp.status)) ? String(sp.status) : term ? '' : 'active';
  const page = Math.max(0, Number.parseInt(String(sp.page ?? '0'), 10) || 0);
  const or: unknown[] = [];
  if (term) {
    const digits = term.replace(/\D/g, '');
    or.push({ lastName: { contains: term, mode: 'insensitive' } }, { firstName: { contains: term, mode: 'insensitive' } }, { preferredName: { contains: term, mode: 'insensitive' } }, { chartNumber: { contains: term.toUpperCase() } });
    const dob = birthDate(term);
    if (dob) or.push({ dateOfBirth: { equals: dob } });
    if (term.includes('@')) or.push({ contactPoints: { some: { valueNormalized: { equals: term.toLowerCase() } } } });
    else if (digits.length >= 7) or.push({ contactPoints: { some: { valueNormalized: { contains: digits } } } });
  }
  const match = or.length ? { OR: or } : {};
  const where = { ...(status ? { status: { equals: status } } : {}), ...match };
  const counts = Object.fromEntries(STATUSES.map((s) => [s, { status: { equals: s }, ...match }]));
  const [data] = await Promise.all([
    q<any>(`query Patients($where: PatientWhereInput!, $skip: Int!, $take: Int!, ${STATUSES.map((s) => `$${s}: PatientWhereInput!`).join(', ')}) {
      patients(where: $where, orderBy: [{ lastName: asc }, { firstName: asc }], skip: $skip, take: $take) {
        id chartNumber firstName lastName preferredName dateOfBirth status preferredLanguage lastVisitOn homeLocation { code } family { name }
        alertsCount(where: { endedAt: { equals: null } })
      }
      count: patientsCount(where: $where)
      ${STATUSES.map((s) => `${s}: patientsCount(where: $${s})`).join('\n')}
      locations(where: { isActive: { equals: true } }, orderBy: { code: asc }) { id code name }
    }`, { where, skip: page * PAGE, take: PAGE, ...counts }),
  ]);
  const href = (patch: Record<string, string | number | undefined>) => {
    const next: Record<string, string | number | undefined> = { q: term || undefined, status: status || undefined, page: undefined, ...patch };
    const qs = Object.entries(next).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&');
    return `/dashboard/platform/patients${qs ? `?${qs}` : ''}`;
  };
  return (
    <Page title="Patients">
      <form className="flex max-w-xl flex-wrap gap-2" action="/dashboard/platform/patients">
        <input name="q" defaultValue={term} placeholder="Name, chart #, date of birth (MM/DD/YYYY), phone or email" className="h-11 min-w-0 flex-1 rounded-md border bg-background px-3 text-base md:h-9 md:text-sm" />
        <button className="h-11 rounded-md border px-3 text-sm md:h-9 hover:bg-muted" type="submit">Search</button>
      </form>
      <Tabs active={status} items={STATUSES.map((s) => ({ key: s, label: title(s), href: href({ status: s }), count: data[s] }))} />
      <Section title={term ? `${data.count} found${status ? ` in ${label(status)}` : ' in all patients'}` : `${data.count} ${label(status)}`} aside={<Link href={href({ new: '1' })} className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-2 md:min-h-0">New patient</Link>}>
        {sp.new ? <div className="mb-4 rounded-lg border p-4"><NewPatientForm locations={(await myOffices(data.locations as { id: string; code: string; name: string }[])).map((l) => ({ id: l.id, code: officeName(l) || l.code }))} /></div> : null}
        {data.patients.length ? data.patients.map((p: any) => (
          <Row key={p.id} href={`/dashboard/platform/patients/${p.id}`}>
            <div className="min-w-0">
              <TitleLine status={p.status}><span className="font-medium">{p.lastName}, {p.preferredName || p.firstName}{p.alertsCount ? <span className="ml-1 text-red-600" title="Medical alerts">⚠</span> : null}</span></TitleLine>
              <Meta>{chartLabel(p.chartNumber)} · born {calendarDate(p.dateOfBirth, 'date')} · {p.homeLocation?.code}{p.family ? ` · ${p.family.name}` : ''}{p.preferredLanguage && p.preferredLanguage !== 'en' ? ` · ${languageName(p.preferredLanguage)}` : ''}</Meta>
            </div>
            <Meta>{p.lastVisitOn ? `Last visit ${calendarDate(p.lastVisitOn)}` : 'No completed visits yet'}</Meta>
          </Row>
        )) : <Empty>{term && status ? <>No {label(status)} patients match. <Link className="inline-flex min-h-11 items-center underline underline-offset-2 md:min-h-0" href={href({ status: undefined })}>Search all patients</Link></> : 'No patients match.'}</Empty>}
        <div className="flex gap-3 pt-2 text-sm">
          {page > 0 ? <Link className="inline-flex min-h-11 items-center underline underline-offset-2 md:min-h-0" href={href({ page: page - 1 })}>← Previous</Link> : null}
          {(page + 1) * PAGE < data.count ? <Link className="inline-flex min-h-11 items-center underline underline-offset-2 md:min-h-0" href={href({ page: page + 1 })}>Next →</Link> : null}
        </div>
      </Section>
    </Page>
  );
}
