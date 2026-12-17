import type { ConfirmParty, Role } from '@/types';

/**
 * Role based permissions.
 *
 * NOTE: profiles are local and have no password, so this is application-level
 * guidance that prevents honest mistakes. It is not secure authentication.
 */
export type Permission =
  | 'manageUsers'
  | 'manageMasters'
  | 'manageDeductions'
  | 'manageRates'
  | 'createHarvest'
  | 'editHarvestTerms'
  | 'manualAdjust'
  | 'weigh'
  | 'reopenSlot'
  | 'closeHarvest'
  | 'manageExpenses'
  | 'generateSettlement'
  | 'recordPayment'
  | 'manageBackup';

const MATRIX: Record<Permission, Role[]> = {
  manageUsers: ['OWNER', 'ADMIN'],
  manageMasters: ['OWNER', 'ADMIN'],
  manageDeductions: ['OWNER', 'ADMIN', 'BROKER'],
  manageRates: ['OWNER', 'ADMIN'],
  createHarvest: ['OWNER', 'ADMIN', 'INCHARGE'],
  editHarvestTerms: ['OWNER', 'ADMIN', 'INCHARGE'],
  manualAdjust: ['OWNER', 'ADMIN'],
  weigh: ['OWNER', 'ADMIN', 'INCHARGE', 'OPERATOR'],
  reopenSlot: ['OWNER', 'ADMIN', 'INCHARGE'],
  closeHarvest: ['OWNER', 'ADMIN', 'INCHARGE'],
  manageExpenses: ['OWNER', 'ADMIN', 'INCHARGE'],
  generateSettlement: ['OWNER', 'ADMIN', 'INCHARGE'],
  recordPayment: ['OWNER', 'ADMIN'],
  manageBackup: ['OWNER', 'ADMIN'],
};

export function can(role: Role | undefined, permission: Permission): boolean {
  return role !== undefined && MATRIX[permission].includes(role);
}

/** Which settlement confirmation a role may give. Farmer and Farm Owner both confirm as owner. */
export function confirmPartyForRole(role: Role | undefined): ConfirmParty | null {
  switch (role) {
    case 'OWNER':
    case 'FARMER':
      return 'OWNER';
    case 'BROKER':
      return 'BROKER';
    case 'INCHARGE':
      return 'INCHARGE';
    default:
      return null;
  }
}
