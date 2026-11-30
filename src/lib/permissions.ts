import type { AppRole } from '@/types/database'

const CUSTOMER_DELETE_ALLOWED_USERNAMES = new Set(['hau.nguyen', 'nhi.pham'])

export const Permissions = {
  canManageCatalog(role?: AppRole | null): boolean {
    return role === 'admin'
  },
  canConfigureWorkflow(role?: AppRole | null): boolean {
    return role === 'admin' || role === 'manager'
  },
  canViewAllCustomersAndCases(role?: AppRole | null): boolean {
    return role === 'admin' || role === 'manager' || role === 'accountant'
  },
  canCreateCaseOrCustomer(role?: AppRole | null): boolean {
    return role === 'admin' || role === 'manager' || role === 'staff'
  },
  canAssignCases(role?: AppRole | null): boolean {
    return role === 'admin' || role === 'manager'
  },
  canViewFinance(role?: AppRole | null): boolean {
    return role === 'admin' || role === 'manager' || role === 'accountant'
  },
  canRecordPayments(role?: AppRole | null): boolean {
    return role === 'admin' || role === 'accountant'
  },
  canViewAuditLogs(role?: AppRole | null): boolean {
    return role === 'admin' || role === 'manager'
  },
  canDeleteCompletedCase(): boolean {
    return true
  },
  canDeleteCustomer(emailOrUsername?: string | null): boolean {
    const raw = (emailOrUsername || '').trim().toLowerCase()
    if (!raw) return false
    const username = raw.includes('@') ? raw.split('@')[0] : raw
    return CUSTOMER_DELETE_ALLOWED_USERNAMES.has(username)
  }
}
