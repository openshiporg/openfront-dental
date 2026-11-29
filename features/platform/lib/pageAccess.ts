/**
 * Platform screens that need a permission the role may lack (R3-5, P6 r1 B5). The sidebar shows the link and the page renders only
 * when the role holds one of them; otherwise the page is a 404. Each set is the screen's own work (the commands it runs), so a role
 * that could only read part of the list does not get a page of forms it cannot use.
 * Plain module: no 'use server' / 'use client', no @/ imports.
 */
import type { Permission } from '../../keystone/access'

export const PLATFORM_PAGE_PERMISSIONS = {
  audit: ['canReadAudit'],
  assistant: ['canReadSignals', 'canDecideProposals', 'canDecideClaimProposals'],
  labs: ['canManageLabCases'],
  prescriptions: ['canPrescribe'],
  reviews: ['canReplyReviews'],
  calls: ['canManageSchedule', 'canMessagePatients'],
  compliance: ['canManageCompliance', 'canReviewPrivacy', 'canApproveRetention'],
  data: ['canImportData', 'canExportData', 'canApproveImports'],
  privacy: ['canReviewPrivacy', 'canReadPhiAudit'],
  // The raw record lists under /dashboard/<list> are an admin's tool, not a front desk's: only roles that manage roles see them.
  records: ['canManageRoles'],
} as const satisfies Record<string, readonly Permission[]>

/** A patient's clinical record (chart, perio, notes, medical history, treatment plans) and images. Not in the sidebar: reached from the patient. */
export const CHART_PAGE_PERMISSIONS = ['canReadClinical', 'canChart', 'canManagePerio', 'canSignClinicalNotes', 'canPrescribe', 'canCompleteProcedures', 'canManageTreatmentPlans', 'canPresentPlans'] as const satisfies readonly Permission[]
export const IMAGING_PAGE_PERMISSIONS = ['canReadClinical', 'canChart', 'canManagePerio', 'canSignClinicalNotes', 'canPrescribe', 'canCompleteProcedures'] as const satisfies readonly Permission[]

export type GatedPage = keyof typeof PLATFORM_PAGE_PERMISSIONS

/** Every permission a gated page checks, for the signed-in user query. */
export const PAGE_GATE_PERMISSIONS = [...new Set(Object.values(PLATFORM_PAGE_PERMISSIONS).flat())] as Permission[]
