import { create } from 'zustand';
import type {
  AccountLedgerEntry,
  AppSettings,
  AuditLogEntry,
  Branch,
  CommunicationDraft,
  Customer,
  DatabaseState,
  MaterialType,
  ModuleKey,
  ReadingType,
  RoleId,
  ShiftAdjustment,
  ShiftRecord,
  ToastMessage,
  VehicleRecord,
  WeighmentTicket,
  WeightSlip,
  WeightUnit,
} from '../types/domain';
import { createSeedData } from '../data/seedData';
import { localStorageRepository } from '../lib/storage';
import { calculateNetWeight, calculateShiftVariance, calculateSlipCharge, convertFromKg } from '../lib/calculations';
import { generateId, nowIso, roundMoney, todayDateStr, currentPeriodStr } from '../lib/utils';

interface WeighBridgeStore {
  db: DatabaseState;
  toasts: ToastMessage[];
  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;

  // Context & Settings
  setActiveRole: (role: RoleId) => void;
  setActiveBranch: (branchId: string) => void;
  toggleTheme: () => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  addBranch: (branch: Omit<Branch, 'id'>) => void;
  updateBranch: (id: string, patch: Partial<Branch>) => void;

  // Module 01: Registry
  addCustomer: (input: Omit<Customer, 'id' | 'createdAt' | 'updatedAt'>) => { ok: boolean; error?: string; id?: string };
  updateCustomer: (id: string, patch: Partial<Customer>) => void;
  addMaterial: (input: Omit<MaterialType, 'id'>) => void;
  updateMaterial: (id: string, patch: Partial<MaterialType>) => void;
  addVehicle: (input: Omit<VehicleRecord, 'id' | 'createdAt' | 'updatedAt' | 'customerAlias'>) => { ok: boolean; error?: string; id?: string };
  updateVehicle: (id: string, patch: Partial<VehicleRecord>) => void;
  toggleVehicleActive: (id: string) => void;

  // Module 02: Queue (First Reading)
  createTicket: (input: {
    branchId: string;
    vehicleId: string;
    customerId: string;
    materialLabel: string;
    driverAlias: string;
    readingType: ReadingType;
    firstReadingKg: number;
    unit: WeightUnit;
    sourceLabel: string;
    destinationLabel: string;
    customTicketId?: string;
  }) => { ok: boolean; error?: string; ticket?: WeighmentTicket };
  cancelTicket: (ticketId: string, reason: string) => { ok: boolean; error?: string };
  archiveTicket: (ticketId: string, archived: boolean) => void;

  // Module 03: Second Reading & Net Weight
  recordSecondReading: (input: {
    ticketRecordId: string;
    secondReadingKg: number;
    readingType?: ReadingType;
    unit: WeightUnit;
    operatorName?: string;
    note?: string;
  }) => { ok: boolean; error?: string; ticket?: WeighmentTicket };
  reviewDiscrepancyHold: (ticketRecordId: string, decision: 'approve' | 'reject', note: string) => { ok: boolean; error?: string };

  // Module 04: Slip & Transaction Desk
  issueSlipFromTicket: (input: {
    ticketRecordId: string;
    rateMode: 'per_weighment' | 'per_mt';
    rateInr: number;
    discountInr?: number;
    taxRatePercent: number;
    sourceLabel?: string;
    destinationLabel?: string;
    postInvoiceNow?: boolean;
  }) => { ok: boolean; error?: string; slip?: WeightSlip };
  markSlipPrinted: (slipId: string) => void;
  reverseSlip: (slipId: string, reason: string) => { ok: boolean; error?: string };

  // Module 05: Shift & Adjustments
  openShift: (input: { branchId: string; operatorShiftLabel: string; operatorName: string; openingCountInr: number; reason?: string }) => { ok: boolean; error?: string; shift?: ShiftRecord };
  closeShift: (shiftId: string, countedCashInr: number, reason: string) => { ok: boolean; error?: string };
  approveShift: (shiftId: string, decision: 'approve' | 'reopen', note: string) => void;
  addShiftAdjustment: (shiftId: string, input: Omit<ShiftAdjustment, 'id' | 'requestedAt' | 'status'>) => void;
  reviewShiftAdjustment: (shiftId: string, adjId: string, decision: 'approved' | 'rejected') => void;

  // Module 06: Accounts Ledger
  addLedgerEntry: (input: Omit<AccountLedgerEntry, 'id' | 'createdAt' | 'entryRef' | 'customerAlias'>) => void;
  recordCustomerPayment: (entryId: string, amountInr: number, paymentLabel: string) => { ok: boolean; error?: string };

  // Communications
  addCommunicationDraft: (draft: Omit<CommunicationDraft, 'id' | 'createdAt' | 'updatedAt'>) => void;
  updateCommunicationStatus: (id: string, status: CommunicationDraft['status'], message?: string) => void;

  // Backup & Reset
  restoreDatabase: (newDb: DatabaseState) => void;
  resetDemoData: () => void;
}

function loadInitialDb(): DatabaseState {
  const existing = localStorageRepository.load();
  if (existing) {
    return existing;
  }
  const seed = createSeedData();
  localStorageRepository.save(seed);
  return seed;
}

function createAudit(
  db: DatabaseState,
  module: ModuleKey,
  action: string,
  entityRef: string,
  summary: string,
  branchId?: string
): AuditLogEntry {
  return {
    id: generateId('AUD'),
    timestamp: nowIso(),
    branchId: branchId ?? (db.settings.activeBranchId === 'ALL' ? db.branches[0]?.id ?? 'br-cbe' : db.settings.activeBranchId),
    actorName: db.settings.activeOperatorName,
    actorRole: db.settings.activeRole,
    module,
    action,
    entityRef,
    summary,
  };
}

function persist(next: DatabaseState): DatabaseState {
  const stamped = { ...next, lastUpdated: nowIso() };
  localStorageRepository.save(stamped);
  return stamped;
}

export const useWeighBridgeStore = create<WeighBridgeStore>((set, get) => ({
  db: loadInitialDb(),
  toasts: [],

  addToast: (toast) => {
    const id = generateId('TST');
    set((s) => ({ toasts: [...s.toasts, { ...toast, id }] }));
    setTimeout(() => {
      get().dismissToast(id);
    }, 4500);
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  setActiveRole: (role) =>
    set((s) => {
      const next = persist({
        ...s.db,
        settings: { ...s.db.settings, activeRole: role },
      });
      return { db: next };
    }),

  setActiveBranch: (branchId) =>
    set((s) => ({
      db: persist({
        ...s.db,
        settings: { ...s.db.settings, activeBranchId: branchId },
      }),
    })),

  toggleTheme: () =>
    set((s) => {
      const nextTheme = s.db.settings.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.classList.toggle('dark', nextTheme === 'dark');
      return {
        db: persist({
          ...s.db,
          settings: { ...s.db.settings, theme: nextTheme },
        }),
      };
    }),

  updateSettings: (patch) =>
    set((s) => {
      const merged = { ...s.db.settings, ...patch };
      if (patch.theme) {
        document.documentElement.classList.toggle('dark', patch.theme === 'dark');
      }
      const next = persist({
        ...s.db,
        settings: merged,
        auditLogs: [
          createAudit(s.db, 'settings', 'update_settings', 'SETTINGS', 'Updated application settings.'),
          ...s.db.auditLogs,
        ],
      });
      return { db: next };
    }),

  addBranch: (branch) =>
    set((s) => {
      const created: Branch = { ...branch, id: generateId('br') };
      return {
        db: persist({
          ...s.db,
          branches: [...s.db.branches, created],
          auditLogs: [
            createAudit(s.db, 'settings', 'add_branch', created.code, `Added branch ${created.name}.`, created.id),
            ...s.db.auditLogs,
          ],
        }),
      };
    }),

  updateBranch: (id, patch) =>
    set((s) => ({
      db: persist({
        ...s.db,
        branches: s.db.branches.map((b) => (b.id === id ? { ...b, ...patch } : b)),
      }),
    })),

  addCustomer: (input) => {
    const { db } = get();
    if (!input.name.trim() || !input.aliasCode.trim()) {
      return { ok: false, error: 'Customer name and alias code are required.' };
    }
    if (db.customers.some((c) => c.aliasCode.toLowerCase() === input.aliasCode.trim().toLowerCase())) {
      return { ok: false, error: `Customer alias code "${input.aliasCode}" already exists.` };
    }
    const now = nowIso();
    const created: Customer = {
      ...input,
      id: generateId('cust'),
      aliasCode: input.aliasCode.trim().toUpperCase(),
      name: input.name.trim(),
      createdAt: now,
      updatedAt: now,
    };
    set((s) => ({
      db: persist({
        ...s.db,
        customers: [created, ...s.db.customers],
        auditLogs: [
          createAudit(s.db, 'registry', 'create_customer', created.aliasCode, `Created customer alias ${created.name}.`, created.branchId),
          ...s.db.auditLogs,
        ],
      }),
    }));
    return { ok: true, id: created.id };
  },

  updateCustomer: (id, patch) =>
    set((s) => ({
      db: persist({
        ...s.db,
        customers: s.db.customers.map((c) => (c.id === id ? { ...c, ...patch, updatedAt: nowIso() } : c)),
      }),
    })),

  addMaterial: (input) =>
    set((s) => ({
      db: persist({
        ...s.db,
        materials: [{ ...input, id: generateId('mat') }, ...s.db.materials],
      }),
    })),

  updateMaterial: (id, patch) =>
    set((s) => ({
      db: persist({
        ...s.db,
        materials: s.db.materials.map((m) => (m.id === id ? { ...m, ...patch } : m)),
      }),
    })),

  addVehicle: (input) => {
    const { db } = get();
    const customer = db.customers.find((c) => c.id === input.customerId);
    if (!customer) return { ok: false, error: 'Please select a valid linked customer.' };
    if (!input.vehiclePlaceholder.trim()) return { ok: false, error: 'Vehicle placeholder is required.' };
    if (
      db.vehicles.some(
        (v) => v.vehiclePlaceholder.toLowerCase() === input.vehiclePlaceholder.trim().toLowerCase()
      )
    ) {
      return { ok: false, error: `Vehicle placeholder "${input.vehiclePlaceholder}" already exists.` };
    }
    if (input.maxGrossKg < input.defaultTareKg) {
      return { ok: false, error: 'Max gross capacity must be >= default tare weight.' };
    }

    const now = nowIso();
    const created: VehicleRecord = {
      ...input,
      id: generateId('veh'),
      vehiclePlaceholder: input.vehiclePlaceholder.trim().toUpperCase(),
      customerAlias: customer.name,
      createdAt: now,
      updatedAt: now,
    };
    set((s) => ({
      db: persist({
        ...s.db,
        vehicles: [created, ...s.db.vehicles],
        auditLogs: [
          createAudit(s.db, 'registry', 'create_vehicle', created.vehiclePlaceholder, `Registered vehicle ${created.vehiclePlaceholder} for ${customer.name}.`, created.branchId),
          ...s.db.auditLogs,
        ],
      }),
    }));
    return { ok: true, id: created.id };
  },

  updateVehicle: (id, patch) =>
    set((s) => {
      const cust = patch.customerId ? s.db.customers.find((c) => c.id === patch.customerId) : undefined;
      return {
        db: persist({
          ...s.db,
          vehicles: s.db.vehicles.map((v) =>
            v.id === id
              ? { ...v, ...patch, customerAlias: cust?.name ?? v.customerAlias, updatedAt: nowIso() }
              : v
          ),
        }),
      };
    }),

  toggleVehicleActive: (id) =>
    set((s) => {
      const target = s.db.vehicles.find((v) => v.id === id);
      if (!target) return s;
      return {
        db: persist({
          ...s.db,
          vehicles: s.db.vehicles.map((v) =>
            v.id === id ? { ...v, active: !v.active, updatedAt: nowIso() } : v
          ),
          auditLogs: [
            createAudit(
              s.db,
              'registry',
              target.active ? 'archive_vehicle' : 'restore_vehicle',
              target.vehiclePlaceholder,
              `${target.active ? 'Archived' : 'Restored'} vehicle ${target.vehiclePlaceholder}.`,
              target.branchId
            ),
            ...s.db.auditLogs,
          ],
        }),
      };
    }),

  createTicket: (input) => {
    const { db } = get();
    const vehicle = db.vehicles.find((v) => v.id === input.vehicleId);
    const customer = db.customers.find((c) => c.id === input.customerId);
    if (!vehicle) return { ok: false, error: 'Selected vehicle record does not exist.' };
    if (!customer) return { ok: false, error: 'Selected customer record does not exist.' };
    if (!Number.isFinite(input.firstReadingKg) || input.firstReadingKg < 0) {
      return { ok: false, error: 'First reading must be a nonnegative number.' };
    }
    if (input.firstReadingKg > vehicle.maxGrossKg) {
      return {
        ok: false,
        error: `First reading (${input.firstReadingKg.toLocaleString('en-IN')} kg) exceeds vehicle max gross capacity (${vehicle.maxGrossKg.toLocaleString('en-IN')} kg).`,
      };
    }

    const seqNum = String(db.tickets.length + 1).padStart(3, '0');
    const ticketId = input.customTicketId?.trim().toUpperCase() || `${db.settings.ticketPrefix}-${seqNum}`;
    if (db.tickets.some((t) => t.ticketId.toLowerCase() === ticketId.toLowerCase())) {
      return { ok: false, error: `Ticket ID "${ticketId}" already exists. Use a unique ID.` };
    }

    const openShift =
      db.shifts.find((sh) => sh.branchId === input.branchId && (sh.status === 'open' || sh.status === 'reopened')) ??
      db.shifts.find((sh) => sh.branchId === input.branchId);

    const now = nowIso();
    const ticket: WeighmentTicket = {
      id: generateId('tkt'),
      ticketId,
      branchId: input.branchId,
      shiftId: openShift?.id ?? 'sh-unassigned',
      vehicleId: vehicle.id,
      vehiclePlaceholder: vehicle.vehiclePlaceholder,
      customerId: customer.id,
      customerAlias: customer.name,
      materialLabel: input.materialLabel.trim() || vehicle.materialLabel,
      driverAlias: input.driverAlias.trim() || vehicle.driverAlias,
      readingType: input.readingType,
      firstReadingKg: Math.round(input.firstReadingKg),
      firstTime: now,
      unit: input.unit,
      discrepancyFlag: false,
      operatorName: db.settings.activeOperatorName,
      sourceLabel: input.sourceLabel.trim() || 'Origin Yard (Demo)',
      destinationLabel: input.destinationLabel.trim() || 'Destination Site (Demo)',
      status: 'pending_second_reading',
      archived: false,
      timeline: [
        {
          id: generateId('ev'),
          timestamp: now,
          stage: 'First Reading',
          actorName: db.settings.activeOperatorName,
          actorRole: db.settings.activeRole,
          note: `Logged ${input.readingType === 'gross_first' ? 'Gross' : 'Tare'} first reading: ${Math.round(input.firstReadingKg).toLocaleString('en-IN')} kg.`,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    set((s) => ({
      db: persist({
        ...s.db,
        tickets: [ticket, ...s.db.tickets],
        shifts: openShift
          ? s.db.shifts.map((sh) =>
              sh.id === openShift.id
                ? { ...sh, postedTicketIds: Array.from(new Set([...sh.postedTicketIds, ticket.ticketId])), updatedAt: now }
                : sh
            )
          : s.db.shifts,
        auditLogs: [
          createAudit(s.db, 'queue', 'create_ticket', ticket.ticketId, `Created queue ticket ${ticket.ticketId} for ${ticket.vehiclePlaceholder} (${ticket.firstReadingKg.toLocaleString('en-IN')} kg).`, ticket.branchId),
          ...s.db.auditLogs,
        ],
      }),
    }));

    return { ok: true, ticket };
  },

  cancelTicket: (ticketId, reason) => {
    const { db } = get();
    const ticket = db.tickets.find((t) => t.id === ticketId);
    if (!ticket) return { ok: false, error: 'Ticket not found.' };
    if (ticket.status === 'billed') {
      return { ok: false, error: 'Billed tickets cannot be cancelled directly. Reverse the issued slip instead.' };
    }
    const now = nowIso();
    set((s) => ({
      db: persist({
        ...s.db,
        tickets: s.db.tickets.map((t) =>
          t.id === ticketId
            ? {
                ...t,
                status: 'cancelled',
                updatedAt: now,
                timeline: [
                  ...t.timeline,
                  {
                    id: generateId('ev'),
                    timestamp: now,
                    stage: 'Cancelled',
                    actorName: s.db.settings.activeOperatorName,
                    actorRole: s.db.settings.activeRole,
                    note: reason || 'Ticket cancelled by operator.',
                  },
                ],
              }
            : t
        ),
        shifts: s.db.shifts.map((sh) =>
          sh.id === ticket.shiftId
            ? {
                ...sh,
                cancelledTicketIds: Array.from(new Set([...sh.cancelledTicketIds, ticket.ticketId])),
                updatedAt: now,
              }
            : sh
        ),
        auditLogs: [
          createAudit(s.db, 'queue', 'cancel_ticket', ticket.ticketId, `Cancelled ticket ${ticket.ticketId}: ${reason}`, ticket.branchId),
          ...s.db.auditLogs,
        ],
      }),
    }));
    return { ok: true };
  },

  archiveTicket: (ticketId, archived) =>
    set((s) => ({
      db: persist({
        ...s.db,
        tickets: s.db.tickets.map((t) => (t.id === ticketId ? { ...t, archived, updatedAt: nowIso() } : t)),
      }),
    })),

  recordSecondReading: ({ ticketRecordId, secondReadingKg, readingType, unit, operatorName, note }) => {
    const { db } = get();
    const ticket = db.tickets.find((t) => t.id === ticketRecordId);
    if (!ticket) return { ok: false, error: 'Ticket not found.' };
    if (['slip_reviewed', 'billed', 'cancelled', 'reversed'].includes(ticket.status)) {
      return { ok: false, error: `Cannot modify second reading on a ${ticket.status.replace('_', ' ')} ticket.` };
    }

    const vehicle = db.vehicles.find((v) => v.id === ticket.vehicleId);
    const chosenType = readingType ?? ticket.readingType;

    const calc = calculateNetWeight({
      readingType: chosenType,
      firstReadingKg: ticket.firstReadingKg,
      secondReadingKg,
      maxGrossKg: vehicle?.maxGrossKg ?? 80000,
      defaultTareKg: vehicle?.defaultTareKg,
      tolerancePercent: db.settings.discrepancyTolerancePercent,
    });

    if (!calc.valid) {
      return { ok: false, error: calc.error };
    }

    const now = nowIso();
    const nextStatus = calc.discrepancyFlag ? 'discrepancy_hold' : 'net_calculated';
    const updated: WeighmentTicket = {
      ...ticket,
      readingType: chosenType,
      secondReadingKg: Math.round(secondReadingKg),
      secondTime: now,
      grossKg: calc.grossKg,
      tareKg: calc.tareKg,
      netKg: calc.netKg,
      unit,
      discrepancyFlag: calc.discrepancyFlag,
      discrepancyReason: calc.discrepancyReason,
      operatorName: operatorName || db.settings.activeOperatorName,
      status: nextStatus,
      updatedAt: now,
      timeline: [
        ...ticket.timeline,
        {
          id: generateId('ev'),
          timestamp: now,
          stage: calc.discrepancyFlag ? 'Discrepancy Hold' : 'Net Calculated',
          actorName: operatorName || db.settings.activeOperatorName,
          actorRole: db.settings.activeRole,
          note: note ? `${calc.explanation} Note: ${note}` : calc.explanation,
        },
      ],
    };

    set((s) => ({
      db: persist({
        ...s.db,
        tickets: s.db.tickets.map((t) => (t.id === ticketRecordId ? updated : t)),
        auditLogs: [
          createAudit(
            s.db,
            'second_reading',
            calc.discrepancyFlag ? 'record_with_hold' : 'calculate_net',
            ticket.ticketId,
            calc.discrepancyFlag
              ? `Recorded 2nd reading for ${ticket.ticketId}; placed on discrepancy hold (${calc.discrepancyReason}).`
              : `Calculated net weight for ${ticket.ticketId}: ${calc.netKg.toLocaleString('en-IN')} kg.`,
            ticket.branchId
          ),
          ...s.db.auditLogs,
        ],
      }),
    }));

    return { ok: true, ticket: updated };
  },

  reviewDiscrepancyHold: (ticketRecordId, decision, note) => {
    const { db } = get();
    const ticket = db.tickets.find((t) => t.id === ticketRecordId);
    if (!ticket) return { ok: false, error: 'Ticket not found.' };
    const now = nowIso();
    const nextStatus = decision === 'approve' ? 'net_calculated' : 'cancelled';
    set((s) => ({
      db: persist({
        ...s.db,
        tickets: s.db.tickets.map((t) =>
          t.id === ticketRecordId
            ? {
                ...t,
                status: nextStatus,
                discrepancyFlag: decision === 'approve' ? false : t.discrepancyFlag,
                reviewedBy: s.db.settings.activeOperatorName,
                reviewedAt: now,
                reviewNote: note,
                updatedAt: now,
                timeline: [
                  ...t.timeline,
                  {
                    id: generateId('ev'),
                    timestamp: now,
                    stage: decision === 'approve' ? 'Hold Cleared' : 'Hold Rejected',
                    actorName: s.db.settings.activeOperatorName,
                    actorRole: s.db.settings.activeRole,
                    note: note || (decision === 'approve' ? 'Approved after supervisor review.' : 'Rejected and cancelled.'),
                  },
                ],
              }
            : t
        ),
        auditLogs: [
          createAudit(s.db, 'second_reading', `hold_${decision}`, ticket.ticketId, `Supervisor ${decision}d discrepancy hold on ${ticket.ticketId}.`, ticket.branchId),
          ...s.db.auditLogs,
        ],
      }),
    }));
    return { ok: true };
  },

  issueSlipFromTicket: ({
    ticketRecordId,
    rateMode,
    rateInr,
    discountInr = 0,
    taxRatePercent,
    sourceLabel,
    destinationLabel,
    postInvoiceNow = true,
  }) => {
    const { db } = get();
    const ticket = db.tickets.find((t) => t.id === ticketRecordId);
    if (!ticket) return { ok: false, error: 'Ticket not found.' };
    if (ticket.status === 'discrepancy_hold') {
      return { ok: false, error: 'Clear the discrepancy hold before issuing an immutable slip.' };
    }
    if (typeof ticket.netKg !== 'number' || typeof ticket.grossKg !== 'number' || typeof ticket.tareKg !== 'number') {
      return { ok: false, error: 'Second reading and net weight must be recorded first.' };
    }
    if (db.slips.some((sl) => sl.ticketRecordId === ticketRecordId && sl.printStatus !== 'voided')) {
      return { ok: false, error: `An active slip already exists for ticket ${ticket.ticketId}.` };
    }

    const charge = calculateSlipCharge({
      netKg: ticket.netKg,
      rateMode,
      rateInr,
      discountInr,
      taxRatePercent,
    });

    const slipNumber = `${db.settings.slipPrefix}-${String(db.slips.length + 1).padStart(3, '0')}`;
    const invoiceRef = postInvoiceNow
      ? `${db.settings.invoicePrefix}-${String(db.ledger.length + 1).padStart(3, '0')}`
      : 'PENDING';
    const now = nowIso();

    const slip: WeightSlip = {
      id: generateId('slp'),
      slipNumber,
      ticketRecordId: ticket.id,
      ticketId: ticket.ticketId,
      branchId: ticket.branchId,
      customerId: ticket.customerId,
      customerAlias: ticket.customerAlias,
      vehiclePlaceholder: ticket.vehiclePlaceholder,
      materialLabel: ticket.materialLabel,
      sourceLabel: sourceLabel?.trim() || ticket.sourceLabel,
      destinationLabel: destinationLabel?.trim() || ticket.destinationLabel,
      invoiceReference: invoiceRef,
      grossKg: ticket.grossKg,
      tareKg: ticket.tareKg,
      netKg: ticket.netKg,
      recordedNetDisplay: convertFromKg(ticket.netKg, ticket.unit),
      unit: ticket.unit,
      rateMode,
      rateInr,
      subtotalInr: charge.subtotalInr,
      discountInr: charge.discountInr,
      taxRatePercent,
      taxAmountInr: charge.taxAmountInr,
      totalChargeInr: charge.totalChargeInr,
      printStatus: 'unprinted',
      printCount: 0,
      version: 1,
      immutable: true,
      approvedBy: db.settings.activeOperatorName,
      approvedAt: now,
      versions: [
        {
          version: 1,
          savedAt: now,
          actorName: db.settings.activeOperatorName,
          reason: 'Initial approved slip',
          netKg: ticket.netKg,
          chargeInr: charge.totalChargeInr,
          status: 'active',
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    const ledgerEntry: AccountLedgerEntry | null = postInvoiceNow
      ? {
          id: generateId('led'),
          entryRef: invoiceRef,
          branchId: ticket.branchId,
          customerId: ticket.customerId,
          customerAlias: ticket.customerAlias,
          ticketId: ticket.ticketId,
          slipNumber,
          materialLabel: ticket.materialLabel,
          vehiclePlaceholder: ticket.vehiclePlaceholder,
          period: currentPeriodStr(),
          date: todayDateStr(),
          entryType: 'invoice',
          feeInr: charge.totalChargeInr,
          paymentInr: 0,
          taxRatePercent,
          taxAmountInr: charge.taxAmountInr,
          paymentLabel: 'On Credit / Pending',
          status: 'unpaid',
          notes: `Issued automatically from ${slipNumber}`,
          createdAt: now,
        }
      : null;

    set((s) => ({
      db: persist({
        ...s.db,
        slips: [slip, ...s.db.slips],
        ledger: ledgerEntry ? [ledgerEntry, ...s.db.ledger] : s.db.ledger,
        tickets: s.db.tickets.map((t) =>
          t.id === ticketRecordId
            ? {
                ...t,
                status: postInvoiceNow ? 'billed' : 'slip_reviewed',
                reviewedBy: s.db.settings.activeOperatorName,
                reviewedAt: now,
                updatedAt: now,
                timeline: [
                  ...t.timeline,
                  {
                    id: generateId('ev'),
                    timestamp: now,
                    stage: postInvoiceNow ? 'Slip Approved & Billed' : 'Slip Reviewed',
                    actorName: s.db.settings.activeOperatorName,
                    actorRole: s.db.settings.activeRole,
                    note: postInvoiceNow
                      ? `Issued ${slipNumber} and posted invoice ${invoiceRef} (₹${charge.totalChargeInr.toFixed(2)}).`
                      : `Issued immutable slip ${slipNumber} (₹${charge.totalChargeInr.toFixed(2)}).`,
                  },
                ],
              }
            : t
        ),
        auditLogs: [
          createAudit(s.db, 'slips', 'issue_slip', slipNumber, `Issued immutable slip ${slipNumber} for ${ticket.ticketId} (${charge.totalChargeInr.toFixed(2)} INR).`, ticket.branchId),
          ...s.db.auditLogs,
        ],
      }),
    }));

    return { ok: true, slip };
  },

  markSlipPrinted: (slipId) =>
    set((s) => ({
      db: persist({
        ...s.db,
        slips: s.db.slips.map((sl) =>
          sl.id === slipId
            ? {
                ...sl,
                printCount: sl.printCount + 1,
                printStatus: sl.printStatus === 'voided' ? 'voided' : sl.printCount === 0 ? 'printed' : 'reprinted',
                updatedAt: nowIso(),
              }
            : sl
        ),
      }),
    })),

  reverseSlip: (slipId, reason) => {
    const { db } = get();
    const slip = db.slips.find((sl) => sl.id === slipId);
    if (!slip) return { ok: false, error: 'Slip not found.' };
    if (slip.printStatus === 'voided') return { ok: false, error: 'Slip is already reversed.' };
    if (!reason.trim()) return { ok: false, error: 'A reversal reason is required for audit trail.' };

    const now = nowIso();
    const nextVersion = slip.version + 1;

    set((s) => ({
      db: persist({
        ...s.db,
        slips: s.db.slips.map((sl) =>
          sl.id === slipId
            ? {
                ...sl,
                printStatus: 'voided',
                version: nextVersion,
                reversedReason: reason.trim(),
                reversedBy: s.db.settings.activeOperatorName,
                reversedAt: now,
                updatedAt: now,
                versions: [
                  ...sl.versions.map((v) => ({ ...v, status: 'superseded' as const })),
                  {
                    version: nextVersion,
                    savedAt: now,
                    actorName: s.db.settings.activeOperatorName,
                    reason: reason.trim(),
                    netKg: sl.netKg,
                    chargeInr: 0,
                    status: 'reversed',
                  },
                ],
              }
            : sl
        ),
        tickets: s.db.tickets.map((t) =>
          t.id === slip.ticketRecordId
            ? {
                ...t,
                status: 'reversed',
                updatedAt: now,
                timeline: [
                  ...t.timeline,
                  {
                    id: generateId('ev'),
                    timestamp: now,
                    stage: 'Reversed',
                    actorName: s.db.settings.activeOperatorName,
                    actorRole: s.db.settings.activeRole,
                    note: `Slip ${slip.slipNumber} reversed: ${reason.trim()}`,
                  },
                ],
              }
            : t
        ),
        ledger: s.db.ledger.map((l) =>
          l.slipNumber === slip.slipNumber
            ? { ...l, status: 'voided', notes: `${l.notes ?? ''} [Reversed: ${reason.trim()}]`.trim() }
            : l
        ),
        auditLogs: [
          createAudit(s.db, 'slips', 'reverse_slip', slip.slipNumber, `Reversed slip ${slip.slipNumber}: ${reason.trim()}`, slip.branchId),
          ...s.db.auditLogs,
        ],
      }),
    }));
    return { ok: true };
  },

  openShift: ({ branchId, operatorShiftLabel, operatorName, openingCountInr, reason }) => {
    const { db } = get();
    if (!operatorShiftLabel.trim()) return { ok: false, error: 'Shift label is required.' };
    if (openingCountInr < 0) return { ok: false, error: 'Opening cash count cannot be negative.' };
    const now = nowIso();
    const shift: ShiftRecord = {
      id: generateId('sh'),
      shiftCode: `SHF-${String(db.shifts.length + 101)}`,
      branchId,
      operatorShiftLabel: operatorShiftLabel.trim(),
      operatorName: operatorName.trim() || db.settings.activeOperatorName,
      date: todayDateStr(),
      startTime: now,
      openingCountInr: roundMoney(openingCountInr),
      postedTicketIds: [],
      cancelledTicketIds: [],
      expectedCashInr: roundMoney(openingCountInr),
      countedCashInr: roundMoney(openingCountInr),
      varianceInr: 0,
      reason: reason?.trim() || 'Shift opened',
      status: 'open',
      adjustments: [],
      createdAt: now,
      updatedAt: now,
    };
    set((s) => ({
      db: persist({
        ...s.db,
        shifts: [shift, ...s.db.shifts],
        auditLogs: [
          createAudit(s.db, 'shifts', 'open_shift', shift.shiftCode, `Opened shift ${shift.shiftCode} (${shift.operatorShiftLabel}).`, branchId),
          ...s.db.auditLogs,
        ],
      }),
    }));
    return { ok: true, shift };
  },

  closeShift: (shiftId, countedCashInr, reason) => {
    const { db } = get();
    const shift = db.shifts.find((sh) => sh.id === shiftId);
    if (!shift) return { ok: false, error: 'Shift not found.' };
    if (countedCashInr < 0) return { ok: false, error: 'Counted cash cannot be negative.' };

    // Calculate cash collected from slips linked to this shift's tickets
    const ticketSet = new Set(shift.postedTicketIds);
    const cashCollected = db.slips
      .filter((sl) => ticketSet.has(sl.ticketId) && sl.printStatus !== 'voided')
      .reduce((sum, sl) => sum + sl.totalChargeInr, 0);

    const adjDelta = shift.adjustments
      .filter((a) => a.status === 'approved')
      .reduce((sum, a) => sum + a.amountDeltaInr, 0);

    const { expectedCashInr, varianceInr } = calculateShiftVariance({
      openingCountInr: shift.openingCountInr,
      cashCollectedInr: cashCollected,
      adjustmentsDeltaInr: adjDelta,
      countedCashInr,
    });

    const now = nowIso();
    const nextStatus = Math.abs(varianceInr) > 0 ? 'pending_approval' : 'closed';

    set((s) => ({
      db: persist({
        ...s.db,
        shifts: s.db.shifts.map((sh) =>
          sh.id === shiftId
            ? {
                ...sh,
                endTime: now,
                expectedCashInr,
                countedCashInr: roundMoney(countedCashInr),
                varianceInr,
                reason: reason.trim() || (varianceInr === 0 ? 'Balanced closure' : 'Closed with variance — supervisor review needed.'),
                status: nextStatus,
                approvedBy: nextStatus === 'closed' ? s.db.settings.activeOperatorName : undefined,
                approvedAt: nextStatus === 'closed' ? now : undefined,
                updatedAt: now,
              }
            : sh
        ),
        auditLogs: [
          createAudit(s.db, 'shifts', 'close_shift', shift.shiftCode, `Closed shift ${shift.shiftCode}. Expected: ₹${expectedCashInr}, Counted: ₹${countedCashInr}, Variance: ₹${varianceInr}.`, shift.branchId),
          ...s.db.auditLogs,
        ],
      }),
    }));
    return { ok: true };
  },

  approveShift: (shiftId, decision, note) =>
    set((s) => {
      const target = s.db.shifts.find((sh) => sh.id === shiftId);
      if (!target) return s;
      const now = nowIso();
      return {
        db: persist({
          ...s.db,
          shifts: s.db.shifts.map((sh) =>
            sh.id === shiftId
              ? {
                  ...sh,
                  status: decision === 'approve' ? 'closed' : 'reopened',
                  approvedBy: decision === 'approve' ? s.db.settings.activeOperatorName : sh.approvedBy,
                  approvedAt: decision === 'approve' ? now : sh.approvedAt,
                  reason: note.trim() ? `${sh.reason} | ${note.trim()}` : sh.reason,
                  updatedAt: now,
                }
              : sh
          ),
          auditLogs: [
            createAudit(s.db, 'shifts', decision === 'approve' ? 'approve_shift' : 'reopen_shift', target.shiftCode, `${decision === 'approve' ? 'Approved closure' : 'Reopened'} shift ${target.shiftCode}.`, target.branchId),
            ...s.db.auditLogs,
          ],
        }),
      };
    }),

  addShiftAdjustment: (shiftId, input) =>
    set((s) => {
      const adj: ShiftAdjustment = {
        ...input,
        id: generateId('adj'),
        requestedAt: nowIso(),
        status: 'pending',
      };
      return {
        db: persist({
          ...s.db,
          shifts: s.db.shifts.map((sh) =>
            sh.id === shiftId
              ? { ...sh, adjustments: [adj, ...sh.adjustments], status: sh.status === 'closed' ? 'pending_approval' : sh.status, updatedAt: nowIso() }
              : sh
          ),
        }),
      };
    }),

  reviewShiftAdjustment: (shiftId, adjId, decision) =>
    set((s) => ({
      db: persist({
        ...s.db,
        shifts: s.db.shifts.map((sh) =>
          sh.id === shiftId
            ? {
                ...sh,
                adjustments: sh.adjustments.map((a) =>
                  a.id === adjId
                    ? { ...a, status: decision, reviewedBy: s.db.settings.activeOperatorName, reviewedAt: nowIso() }
                    : a
                ),
                updatedAt: nowIso(),
              }
            : sh
        ),
      }),
    })),

  addLedgerEntry: (input) =>
    set((s) => {
      const customer = s.db.customers.find((c) => c.id === input.customerId);
      const entry: AccountLedgerEntry = {
        ...input,
        id: generateId('led'),
        entryRef: `${s.db.settings.invoicePrefix}-${String(s.db.ledger.length + 1).padStart(3, '0')}`,
        customerAlias: customer?.name ?? 'Unknown Customer',
        createdAt: nowIso(),
      };
      return {
        db: persist({
          ...s.db,
          ledger: [entry, ...s.db.ledger],
          auditLogs: [
            createAudit(s.db, 'accounts', 'add_ledger_entry', entry.entryRef, `Posted ${entry.entryType} ${entry.entryRef} for ${entry.customerAlias}.`, entry.branchId),
            ...s.db.auditLogs,
          ],
        }),
      };
    }),

  recordCustomerPayment: (entryId, amountInr, paymentLabel) => {
    const { db } = get();
    const entry = db.ledger.find((l) => l.id === entryId);
    if (!entry) return { ok: false, error: 'Ledger entry not found.' };
    if (entry.status === 'voided') return { ok: false, error: 'Cannot record payment on a voided entry.' };
    if (!Number.isFinite(amountInr) || amountInr <= 0) return { ok: false, error: 'Payment amount must be greater than zero.' };

    const nextPaid = roundMoney(Math.min(entry.feeInr, entry.paymentInr + amountInr));
    const nextStatus = nextPaid >= entry.feeInr ? 'paid' : 'partial';

    set((s) => ({
      db: persist({
        ...s.db,
        ledger: s.db.ledger.map((l) =>
          l.id === entryId
            ? { ...l, paymentInr: nextPaid, paymentLabel: paymentLabel || l.paymentLabel, status: nextStatus }
            : l
        ),
        auditLogs: [
          createAudit(s.db, 'accounts', 'record_payment', entry.entryRef, `Recorded ₹${amountInr.toFixed(2)} (${paymentLabel}) on ${entry.entryRef}.`, entry.branchId),
          ...s.db.auditLogs,
        ],
      }),
    }));
    return { ok: true };
  },

  addCommunicationDraft: (draft) =>
    set((s) => {
      const now = nowIso();
      return {
        db: persist({
          ...s.db,
          communications: [
            { ...draft, id: generateId('comm'), createdAt: now, updatedAt: now },
            ...s.db.communications,
          ],
        }),
      };
    }),

  updateCommunicationStatus: (id, status, message) =>
    set((s) => ({
      db: persist({
        ...s.db,
        communications: s.db.communications.map((c) =>
          c.id === id ? { ...c, status, message: message ?? c.message, updatedAt: nowIso() } : c
        ),
      }),
    })),

  restoreDatabase: (newDb) =>
    set(() => {
      document.documentElement.classList.toggle('dark', newDb.settings.theme === 'dark');
      return { db: persist(newDb) };
    }),

  resetDemoData: () =>
    set(() => {
      const seed = createSeedData();
      document.documentElement.classList.toggle('dark', seed.settings.theme === 'dark');
      localStorageRepository.save(seed);
      return { db: seed };
    }),
}));
