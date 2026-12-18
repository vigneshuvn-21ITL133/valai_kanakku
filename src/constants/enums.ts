import type {
  ConfirmParty,
  ExpenseAllocation,
  ExpenseCategory,
  HarvestStatus,
  PaymentMode,
  Role,
  SettlementStatus,
  SlotStatus,
} from '@/types';
import type { PaymentStatus } from '@/calculations/payment';

export const ROLES: Role[] = ['OWNER', 'FARMER', 'BROKER', 'INCHARGE', 'OPERATOR', 'ADMIN'];
export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'TEA',
  'FOOD',
  'LABOUR',
  'TRANSPORT',
  'LOADING',
  'OTHER',
];
export const ALLOCATIONS: ExpenseAllocation[] = ['FARMER', 'BROKER', 'INCHARGE', 'NONE'];
export const PAYMENT_MODES: PaymentMode[] = ['CASH', 'UPI', 'BANK', 'CHEQUE', 'OTHER'];
export const SETTLEMENT_STATUSES: SettlementStatus[] = ['PENDING', 'DISPUTED', 'APPROVED', 'SUPERSEDED'];
export const HARVEST_STATUSES: HarvestStatus[] = ['OPEN', 'COMPLETED', 'SETTLED'];
export const SLOT_STATUSES: SlotStatus[] = ['OPEN', 'COMPLETED', 'CLOSED_INCOMPLETE'];
export const PARTIES: ConfirmParty[] = ['OWNER', 'BROKER', 'INCHARGE'];
export const PAY_STATUSES: PaymentStatus[] = ['PENDING', 'PARTIAL', 'PAID'];

export const LOG_MODULES = [
  'USER',
  'FARM',
  'VARIETY',
  'BROKER',
  'INCHARGE',
  'DEDUCTION',
  'RATE',
  'HARVEST',
  'WEIGHING',
  'COMMISSION',
  'EXPENSE',
  'SETTLEMENT',
  'CONFIRMATION',
  'INVOICE',
  'PAYMENT',
  'BACKUP',
  'SETTINGS',
  'SHEET',
] as const;

export const REPORT_TYPES = [
  'daily',
  'weekly',
  'monthly',
  'farm',
  'variety',
  'brokerCommission',
  'inchargeCommission',
  'expense',
  'settlement',
  'pending',
] as const;
export type ReportType = (typeof REPORT_TYPES)[number];
