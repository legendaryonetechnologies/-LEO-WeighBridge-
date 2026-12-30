export type WeightUnit = 'kg' | 'MT' | 'qtl';

export type RoleId =
  | 'super_admin'
  | 'business_admin'
  | 'employee'
  | 'weighbridge_operator'
  | 'gate_clerk'
  | 'supervisor'
  | 'client_account_clerk';

export type PermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'approve'
  | 'review'
  | 'archive'
  | 'export'
  | 'configure';

export type ModuleKey =
  | 'dashboard'
  | 'registry'
  | 'queue'
  | 'second_reading'
  | 'slips'
  | 'shifts'
  | 'accounts'
  | 'communications'
  | 'assistant'
  | 'settings';

export type TicketStatus =
  | 'pending_second_reading'
  | 'net_calculated'
  | 'discrepancy_hold'
  | 'slip_reviewed'
  | 'billed'
  | 'cancelled'
  | 'reversed';

export type ReadingType = 'gross_first' | 'tare_first';
export type PrintStatus = 'unprinted' | 'printed' | 'reprinted' | 'voided';
export type ShiftStatus = 'open' | 'pending_approval' | 'closed' | 'reopened';
export type PaymentStatus = 'unpaid' | 'partial' | 'paid' | 'voided';
export type VehicleType = 'Tipper' | 'Trailer' | 'Flatbed' | 'Tanker' | 'Container' | 'LCV';

export interface Branch {
  id: string;
  code: string;
  name: string;
  locationLabel: string;
  weighbridgeLabel: string;
  capacityMt: number;
  active: boolean;
  demoStatusNote: string;
}

export interface Customer {
  id: string;
  aliasCode: string;
  name: string;
  category: 'Quarry' | 'Steel & Cement' | 'Agro & Grain' | 'Logistics' | 'Manufacturing';
  contactAlias: string;
  phonePlaceholder: string;
  gstinDemoPlaceholder: string;
  creditLimitInr: number;
  defaultRatePerWeighment: number;
  branchId: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MaterialType {
  id: string;
  code: string;
  label: string;
  category: 'Aggregates' | 'Metals' | 'Agri' | 'Bulk Liquid' | 'General Cargo';
  defaultUnit: WeightUnit;
  defaultRatePerMt: number;
  active: boolean;
}

export interface VehicleRecord {
  id: string;
  reference: string;
  vehiclePlaceholder: string;
  typeLabel: VehicleType;
  customerId: string;
  customerAlias: string;
  materialLabel: string;
  driverAlias: string;
  defaultTareKg: number;
  maxGrossKg: number;
  branchId: string;
  active: boolean;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WeighmentTimelineEvent {
  id: string;
  timestamp: string;
  stage: string;
  actorName: string;
  actorRole: RoleId;
  note: string;
}

export interface WeighmentTicket {
  id: string;
  ticketId: string;
  branchId: string;
  shiftId: string;
  vehicleId: string;
  vehiclePlaceholder: string;
  customerId: string;
  customerAlias: string;
  materialLabel: string;
  driverAlias: string;
  readingType: ReadingType;
  firstReadingKg: number;
  firstTime: string;
  secondReadingKg?: number;
  secondTime?: string;
  grossKg?: number;
  tareKg?: number;
  netKg?: number;
  unit: WeightUnit;
  discrepancyFlag: boolean;
  discrepancyReason?: string;
  operatorName: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
  sourceLabel: string;
  destinationLabel: string;
  status: TicketStatus;
  archived: boolean;
  timeline: WeighmentTimelineEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface SlipVersion {
  version: number;
  savedAt: string;
  actorName: string;
  reason: string;
  netKg: number;
  chargeInr: number;
  status: 'active' | 'superseded' | 'reversed';
}

export interface WeightSlip {
  id: string;
  slipNumber: string;
  ticketRecordId: string;
  ticketId: string;
  branchId: string;
  customerId: string;
  customerAlias: string;
  vehiclePlaceholder: string;
  materialLabel: string;
  sourceLabel: string;
  destinationLabel: string;
  invoiceReference: string;
  grossKg: number;
  tareKg: number;
  netKg: number;
  recordedNetDisplay: number;
  unit: WeightUnit;
  rateMode: 'per_weighment' | 'per_mt';
  rateInr: number;
  subtotalInr: number;
  discountInr: number;
  taxRatePercent: number;
  taxAmountInr: number;
  totalChargeInr: number;
  printStatus: PrintStatus;
  printCount: number;
  version: number;
  immutable: boolean;
  reversedReason?: string;
  reversedBy?: string;
  reversedAt?: string;
  approvedBy: string;
  approvedAt: string;
  versions: SlipVersion[];
  createdAt: string;
  updatedAt: string;
}

export interface ShiftAdjustment {
  id: string;
  ticketId?: string;
  type: 'reversal' | 'cash_correction' | 'rate_override' | 'manual_note';
  amountDeltaInr: number;
  reason: string;
  requestedBy: string;
  requestedAt: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface ShiftRecord {
  id: string;
  shiftCode: string;
  branchId: string;
  operatorShiftLabel: string;
  operatorName: string;
  date: string;
  startTime: string;
  endTime?: string;
  openingCountInr: number;
  postedTicketIds: string[];
  cancelledTicketIds: string[];
  expectedCashInr: number;
  countedCashInr: number;
  varianceInr: number;
  reason: string;
  status: ShiftStatus;
  approvedBy?: string;
  approvedAt?: string;
  adjustments: ShiftAdjustment[];
  createdAt: string;
  updatedAt: string;
}

export interface AccountLedgerEntry {
  id: string;
  entryRef: string;
  branchId: string;
  customerId: string;
  customerAlias: string;
  ticketId?: string;
  slipNumber?: string;
  materialLabel: string;
  vehiclePlaceholder: string;
  period: string;
  date: string;
  entryType: 'invoice' | 'payment' | 'reversal' | 'deposit';
  feeInr: number;
  paymentInr: number;
  taxRatePercent: number;
  taxAmountInr: number;
  paymentLabel: string;
  status: PaymentStatus;
  notes?: string;
  createdAt: string;
}

export interface CommunicationDraft {
  id: string;
  branchId: string;
  eventType: 'first_reading' | 'slip_issued' | 'invoice_due' | 'shift_closed' | 'discrepancy_hold';
  recipientAlias: string;
  relatedRef: string;
  message: string;
  status: 'draft' | 'copied_demo' | 'marked_simulated';
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  branchId: string;
  actorName: string;
  actorRole: RoleId;
  module: ModuleKey;
  action: string;
  entityRef: string;
  summary: string;
}

export interface AppSettings {
  companyName: string;
  productName: string;
  tagline: string;
  officialWebsite: string;
  gstinDemoPlaceholder: string;
  taxLabel: string;
  defaultTaxRatePercent: number;
  currencySymbol: string;
  defaultWeighmentRateInr: number;
  defaultUnit: WeightUnit;
  discrepancyTolerancePercent: number;
  ticketPrefix: string;
  slipPrefix: string;
  invoicePrefix: string;
  workingHoursLabel: string;
  slipFooterNote: string;
  demoWatermarkText: string;
  theme: 'light' | 'dark';
  activeBranchId: string; // 'ALL' or branch.id
  activeRole: RoleId;
  activeOperatorName: string;
  whatsappTemplates: {
    slip_issued: string;
    invoice_due: string;
    discrepancy_hold: string;
    shift_closed: string;
  };
}

export interface DatabaseState {
  schemaVersion: number;
  lastUpdated: string;
  branches: Branch[];
  customers: Customer[];
  materials: MaterialType[];
  vehicles: VehicleRecord[];
  tickets: WeighmentTicket[];
  slips: WeightSlip[];
  shifts: ShiftRecord[];
  ledger: AccountLedgerEntry[];
  communications: CommunicationDraft[];
  auditLogs: AuditLogEntry[];
  settings: AppSettings;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  description?: string;
}
