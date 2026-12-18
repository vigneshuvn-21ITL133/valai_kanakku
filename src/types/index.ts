/**
 * Domain types. All money and weight values are stored as decimal STRINGS
 * (never JS numbers) so that JSON round-trips never introduce rounding errors.
 */

export type DecimalString = string;
/** Calendar date, `YYYY-MM-DD`. */
export type DateString = string;
/** ISO-8601 timestamp. */
export type Timestamp = string;

export type Language = 'en' | 'ta';

export type Role = 'OWNER' | 'FARMER' | 'BROKER' | 'INCHARGE' | 'OPERATOR' | 'ADMIN';

/** The three parties that must confirm a settlement. */
export type ConfirmParty = 'OWNER' | 'BROKER' | 'INCHARGE';

export interface User {
  id: string;
  name: string;
  phone?: string;
  role: Role;
  /** Optional link to a Broker / Incharge record for BROKER / INCHARGE profiles. */
  linkedId?: string;
  active: boolean;
  createdAt: Timestamp;
}

export interface Farm {
  id: string;
  name: string;
  ownerName: string;
  phone?: string;
  village?: string;
  district?: string;
  location?: string;
  createdAt: Timestamp;
}

export interface Variety {
  id: string;
  nameEn: string;
  nameTa?: string;
  active: boolean;
  createdAt: Timestamp;
}

export type CommissionMethod = 'FIXED' | 'PER_KG' | 'PER_THAAR' | 'PERCENT';

export interface CommissionConfig {
  method: CommissionMethod;
  value: DecimalString;
}

export interface Broker {
  id: string;
  name: string;
  phone?: string;
  defaultCommission?: CommissionConfig;
  active: boolean;
  createdAt: Timestamp;
}

export interface Incharge {
  id: string;
  name: string;
  phone?: string;
  defaultCommission?: CommissionConfig;
  active: boolean;
  createdAt: Timestamp;
}

export interface DeductionRule {
  id: string;
  name: string;
  /** When set, this rule is the default for that broker. */
  brokerId?: string;
  kgPerThaar: DecimalString;
  active: boolean;
  createdAt: Timestamp;
}

export interface DailyRate {
  id: string;
  varietyId: string;
  date: DateString;
  ratePerKg: DecimalString;
  createdAt: Timestamp;
}

/** Historical snapshot of the deduction rule used by a harvest. */
export interface DeductionSnapshot {
  ruleId?: string;
  name: string;
  kgPerThaar: DecimalString;
}

export type HarvestStatus = 'OPEN' | 'COMPLETED' | 'SETTLED';

export interface HarvestSession {
  id: string;
  /** Human readable id, e.g. `VH-2026-001`. */
  code: string;
  farmId: string;
  date: DateString;
  varietyId: string;
  brokerId: string;
  inchargeId: string;
  cuttingTeam?: string;
  notes?: string;
  /** Snapshot of the rate applied to this harvest. */
  ratePerKg: DecimalString;
  deduction: DeductionSnapshot;
  /** Manual extra deduction in KG (may be negative). Needs permission + reason. */
  manualAdjustmentKg: DecimalString;
  manualAdjustmentReason?: string;
  status: HarvestStatus;
  createdBy?: string;
  createdAt: Timestamp;
}

export type SlotStatus = 'OPEN' | 'COMPLETED' | 'CLOSED_INCOMPLETE';

export interface Slot {
  id: string;
  harvestId: string;
  slotNo: number;
  /** First Thaar number this slot will receive. Thaar numbers stay sequential. */
  firstThaarNo: number;
  status: SlotStatus;
  closeReason?: string;
  createdAt: Timestamp;
  completedAt?: Timestamp;
}

export interface ThaarEntry {
  id: string;
  harvestId: string;
  slotId: string;
  thaarNo: number;
  weightKg: DecimalString;
  operatorId?: string;
  enteredAt: Timestamp;
  updatedAt: Timestamp;
}

export type CommissionParty = 'BROKER' | 'INCHARGE';
export type PayStatus = 'PENDING' | 'PAID';

export interface Commission {
  id: string;
  harvestId: string;
  party: CommissionParty;
  method: CommissionMethod;
  value: DecimalString;
  status: PayStatus;
  createdAt: Timestamp;
}

export type ExpenseCategory =
  | 'TEA'
  | 'FOOD'
  | 'LABOUR'
  | 'TRANSPORT'
  | 'LOADING'
  | 'OTHER';

/** Who bears this expense. Exactly one value per expense => no double deduction. */
export type ExpenseAllocation = 'FARMER' | 'BROKER' | 'INCHARGE' | 'NONE';

export interface Expense {
  id: string;
  harvestId: string;
  slotId?: string;
  category: ExpenseCategory;
  amount: DecimalString;
  paidTo: string;
  paidBy: string;
  allocation: ExpenseAllocation;
  notes?: string;
  at: Timestamp;
}

export type SettlementStatus = 'PENDING' | 'DISPUTED' | 'APPROVED' | 'SUPERSEDED';

export interface SettlementSlotLine {
  slotNo: number;
  thaars: { thaarNo: number; weightKg: DecimalString }[];
  thaarCount: number;
  grossKg: DecimalString;
  deductionKg: DecimalString;
  netKg: DecimalString;
}

export interface SettlementExpenseLine {
  id: string;
  category: ExpenseCategory;
  amount: DecimalString;
  allocation: ExpenseAllocation;
  paidTo: string;
  paidBy: string;
  slotNo?: number;
}

/** Complete, self-contained calculation result. Invoices are built from this only. */
export interface SettlementSnapshot {
  slotCount: number;
  thaarCount: number;
  slots: SettlementSlotLine[];
  grossKg: DecimalString;
  slotDeductionKg: DecimalString;
  manualAdjustmentKg: DecimalString;
  deductionKg: DecimalString;
  netKg: DecimalString;
  ratePerKg: DecimalString;
  kgPerThaar: DecimalString;
  bananaValue: DecimalString;
  brokerCommissionConfig: CommissionConfig;
  inchargeCommissionConfig: CommissionConfig;
  brokerCommission: DecimalString;
  inchargeCommission: DecimalString;
  expenses: SettlementExpenseLine[];
  expenseTotal: DecimalString;
  farmerExpenses: DecimalString;
  brokerExpenses: DecimalString;
  inchargeExpenses: DecimalString;
  separateExpenses: DecimalString;
  /** Broker commission after broker-allocated expenses. */
  brokerNetCommission: DecimalString;
  inchargeNetCommission: DecimalString;
  farmerCredits: DecimalString;
  finalAmount: DecimalString;
  warnings: string[];
}

/** Reference data frozen at the moment the settlement was generated. */
export interface SettlementParties {
  harvestCode: string;
  harvestDate: DateString;
  farmName: string;
  ownerName: string;
  ownerPhone?: string;
  village?: string;
  varietyEn: string;
  varietyTa?: string;
  brokerName: string;
  inchargeName: string;
}

export interface Settlement {
  id: string;
  harvestId: string;
  revision: number;
  status: SettlementStatus;
  snapshot: SettlementSnapshot;
  parties: SettlementParties;
  createdBy?: string;
  createdAt: Timestamp;
  approvedAt?: Timestamp;
  supersededAt?: Timestamp;
}

export type ConfirmDecision = 'CONFIRMED' | 'DISPUTED';

export interface Confirmation {
  id: string;
  settlementId: string;
  harvestId: string;
  revision: number;
  party: ConfirmParty;
  userId: string;
  userName: string;
  decision: ConfirmDecision;
  note?: string;
  at: Timestamp;
}

export type InvoiceLanguage = 'en' | 'ta' | 'both';

export interface Invoice {
  id: string;
  number: string;
  settlementId: string;
  harvestId: string;
  revision: number;
  language: InvoiceLanguage;
  fileUri?: string;
  createdBy?: string;
  createdAt: Timestamp;
}

export type PaymentMode = 'CASH' | 'UPI' | 'BANK' | 'CHEQUE' | 'OTHER';

export interface Payment {
  id: string;
  settlementId: string;
  harvestId: string;
  amount: DecimalString;
  mode: PaymentMode;
  reference?: string;
  date: DateString;
  receivedBy: string;
  notes?: string;
  createdAt: Timestamp;
}

export interface ActivityLog {
  id: string;
  userId?: string;
  action: string;
  module: string;
  description: string;
  oldValue?: string;
  newValue?: string;
  entityId?: string;
  timestamp: Timestamp;
}

export interface Settings {
  id: 'app';
  language: Language;
  activeUserId?: string;
  lastBackupAt?: Timestamp;
  createdAt: Timestamp;
}

export type SheetQuality = 'FIRST' | 'SECOND';
export type SheetDeduction = '2' | '2.5';

/** One row of the paper weighing slip. */
export interface SheetRow {
  id: string;
  count: string;
  thaarCount: string;
  weightKg: string;
  quality: SheetQuality;
}

/** A confirmed calculation from an uploaded weighing-slip photo. Snapshot, never recalculated. */
export interface UploadedSheet {
  id: string;
  photoFile: string; // file name inside the private sheet-photos folder
  landName: string;
  landOwner: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  brokerName?: string;
  vehicleNo?: string;
  rows: SheetRow[];
  deductionPerCount: SheetDeduction;
  ratePerKg: string;
  result: {
    totalCount: string;
    totalThaarCount: string;
    grossKg: string;
    firstKg: string;
    secondKg: string;
    secondCountedKg: string;
    adjustedGrossKg: string;
    deductionKg: string;
    finalKg: string;
    finalPrice: string;
  };
  createdBy?: string;
  createdAt: string;
}

/** Logical collections persisted as individual JSON files. */
export interface Entities {
  users: User;
  farms: Farm;
  varieties: Variety;
  brokers: Broker;
  incharges: Incharge;
  harvests: HarvestSession;
  slots: Slot;
  thaars: ThaarEntry;
  deductionRules: DeductionRule;
  dailyRates: DailyRate;
  commissions: Commission;
  expenses: Expense;
  settlements: Settlement;
  confirmations: Confirmation;
  invoices: Invoice;
  payments: Payment;
  activityLogs: ActivityLog;
  uploadedSheets: UploadedSheet;
}

export type CollectionKey = keyof Entities;

export type DataSnapshot = { [K in CollectionKey]: Entities[K][] };
