import type { DatabaseState } from '../types/domain';
import { formatINR, roundMoney } from './utils';
import { convertFromKg } from './calculations';

export interface AssistantResponse {
  title: string;
  summary: string;
  appliedFilterLabel: string;
  metrics: Array<{ label: string; value: string }>;
  links: Array<{ label: string; to: string; meta?: string }>;
  abstained?: boolean;
}

export const SUGGESTED_QUESTIONS = [
  'How many tickets are pending second reading?',
  'Show total net weight recorded and ticket count',
  'Which tickets are on discrepancy hold?',
  'What are the current client receivable balances?',
  'Summarize shift variances and pending approvals',
  'List active vehicles and registered customers',
  'Which slips are unprinted or reversed?',
];

/**
 * Deterministic rule-based local assistant.
 * Strictly reads stored demo state — zero external AI, zero fabricated data.
 */
export function runLocalAssistant(query: string, db: DatabaseState): AssistantResponse {
  const q = query.trim().toLowerCase();
  const branchId = db.settings.activeBranchId;
  const branchName =
    branchId === 'ALL'
      ? 'All Branches'
      : db.branches.find((b) => b.id === branchId)?.name ?? branchId;

  const tickets = db.tickets.filter((t) => !t.archived && (branchId === 'ALL' || t.branchId === branchId));
  const slips = db.slips.filter((s) => branchId === 'ALL' || s.branchId === branchId);
  const shifts = db.shifts.filter((s) => branchId === 'ALL' || s.branchId === branchId);
  const ledger = db.ledger.filter((l) => branchId === 'ALL' || l.branchId === branchId);
  const vehicles = db.vehicles.filter((v) => v.active && (branchId === 'ALL' || v.branchId === branchId));
  const customers = db.customers.filter((c) => c.active && (branchId === 'ALL' || c.branchId === branchId));

  const filterNote = `Scope: ${branchName} (Local stored demo records only — simulated assistant)`;

  if (!q) {
    return {
      title: 'Ask about stored weighbridge data',
      summary: 'Select a suggested question or type keywords such as "pending", "net weight", "discrepancy", "balance", "shift", "slip", or "vehicle".',
      appliedFilterLabel: filterNote,
      metrics: [],
      links: [],
      abstained: true,
    };
  }

  if (q.includes('pending') && (q.includes('second') || q.includes('reading') || q.includes('queue') || q.includes('ticket'))) {
    const pending = tickets.filter((t) => t.status === 'pending_second_reading');
    return {
      title: 'Pending Second Reading Queue',
      summary:
        pending.length > 0
          ? `There are ${pending.length} open ticket(s) awaiting a second reading in ${branchName}.`
          : `No tickets are currently pending a second reading in ${branchName}.`,
      appliedFilterLabel: `${filterNote} • status = pending_second_reading`,
      metrics: [
        { label: 'Pending tickets', value: String(pending.length) },
        { label: 'Total active tickets', value: String(tickets.length) },
      ],
      links: pending.slice(0, 6).map((t) => ({
        label: `${t.ticketId} — ${t.vehiclePlaceholder}`,
        to: `/second-reading?ticket=${encodeURIComponent(t.id)}`,
        meta: `${t.customerAlias} • ${t.materialLabel} (${t.firstReadingKg.toLocaleString('en-IN')} kg 1st)`,
      })),
    };
  }

  if (q.includes('discrepanc') || q.includes('hold') || q.includes('exception')) {
    const held = tickets.filter((t) => t.status === 'discrepancy_hold' || t.discrepancyFlag);
    return {
      title: 'Discrepancy Holds & Exceptions',
      summary:
        held.length > 0
          ? `Found ${held.length} ticket(s) flagged with a weight discrepancy or on supervisor hold.`
          : 'No discrepancy holds are currently recorded in this branch scope.',
      appliedFilterLabel: `${filterNote} • discrepancyFlag = true OR status = discrepancy_hold`,
      metrics: [
        { label: 'Flagged tickets', value: String(held.length) },
        { label: 'On hold', value: String(held.filter((t) => t.status === 'discrepancy_hold').length) },
      ],
      links: held.slice(0, 6).map((t) => ({
        label: `${t.ticketId} — ${t.vehiclePlaceholder}`,
        to: `/second-reading?ticket=${encodeURIComponent(t.id)}`,
        meta: t.discrepancyReason ?? 'Manual review required',
      })),
    };
  }

  if (q.includes('net weight') || q.includes('tonnage') || q.includes('total') || q.includes('recorded')) {
    const completed = tickets.filter((t) => typeof t.netKg === 'number' && !['cancelled', 'reversed'].includes(t.status));
    const totalNetKg = completed.reduce((sum, t) => sum + (t.netKg ?? 0), 0);
    return {
      title: 'Net Weight Recorded Summary',
      summary: `${completed.length} valid weighment(s) contribute to a combined net weight of ${convertFromKg(totalNetKg, 'MT').toFixed(3)} MT (${totalNetKg.toLocaleString('en-IN')} kg). Cancelled and reversed tickets are excluded.`,
      appliedFilterLabel: `${filterNote} • excludes cancelled/reversed`,
      metrics: [
        { label: 'Total Net (MT)', value: `${convertFromKg(totalNetKg, 'MT').toFixed(3)} MT` },
        { label: 'Total Net (kg)', value: `${totalNetKg.toLocaleString('en-IN')} kg` },
        { label: 'Completed tickets', value: String(completed.length) },
      ],
      links: [
        { label: 'Open Accounts & Reports Centre', to: '/accounts?tab=reports', meta: 'View full material & vehicle breakdown' },
        { label: 'View Weighment Queue', to: '/queue', meta: `${tickets.length} active records` },
      ],
    };
  }

  if (q.includes('balance') || q.includes('receiv') || q.includes('due') || q.includes('account') || q.includes('payment') || q.includes('client')) {
    const byCustomer = new Map<string, { alias: string; fees: number; paid: number }>();
    for (const entry of ledger) {
      if (entry.status === 'voided') continue;
      const existing = byCustomer.get(entry.customerId) ?? { alias: entry.customerAlias, fees: 0, paid: 0 };
      existing.fees = roundMoney(existing.fees + entry.feeInr);
      existing.paid = roundMoney(existing.paid + entry.paymentInr);
      byCustomer.set(entry.customerId, existing);
    }
    const rows = Array.from(byCustomer.values())
      .map((r) => ({ ...r, balance: roundMoney(r.fees - r.paid) }))
      .sort((a, b) => b.balance - a.balance);
    const totalReceivable = roundMoney(rows.reduce((s, r) => s + Math.max(0, r.balance), 0));

    return {
      title: 'Client Receivable Balances',
      summary: `Total outstanding client receivables in ${branchName}: ${formatINR(totalReceivable)} across ${rows.filter((r) => r.balance > 0).length} account(s).`,
      appliedFilterLabel: `${filterNote} • ledger excludes voided entries`,
      metrics: [
        { label: 'Total Receivables', value: formatINR(totalReceivable) },
        { label: 'Accounts with Balance', value: String(rows.filter((r) => r.balance > 0).length) },
      ],
      links: rows.slice(0, 6).map((r) => ({
        label: r.alias,
        to: '/accounts',
        meta: `Balance: ${formatINR(r.balance)} (Billed ${formatINR(r.fees)} / Paid ${formatINR(r.paid)})`,
      })),
    };
  }

  if (q.includes('shift') || q.includes('variance') || q.includes('cash') || q.includes('approval')) {
    const openShifts = shifts.filter((s) => s.status === 'open' || s.status === 'reopened');
    const pendingShifts = shifts.filter((s) => s.status === 'pending_approval');
    const totalVariance = roundMoney(shifts.reduce((s, sh) => s + sh.varianceInr, 0));
    const pendingAdjustments = shifts.reduce(
      (s, sh) => s + sh.adjustments.filter((a) => a.status === 'pending').length,
      0
    );

    return {
      title: 'Shift & Variance Status',
      summary: `There are ${openShifts.length} open shift(s), ${pendingShifts.length} pending approval, and ${pendingAdjustments} pending adjustment request(s). Net cumulative variance is ${formatINR(totalVariance)}.`,
      appliedFilterLabel: `${filterNote} • all shift statuses`,
      metrics: [
        { label: 'Open Shifts', value: String(openShifts.length) },
        { label: 'Pending Approval', value: String(pendingShifts.length) },
        { label: 'Net Variance', value: formatINR(totalVariance) },
        { label: 'Pending Adjustments', value: String(pendingAdjustments) },
      ],
      links: shifts.slice(0, 5).map((sh) => ({
        label: `${sh.shiftCode} — ${sh.operatorShiftLabel}`,
        to: '/shifts',
        meta: `Status: ${sh.status.replace('_', ' ')} • Variance: ${formatINR(sh.varianceInr)}`,
      })),
    };
  }

  if (q.includes('slip') || q.includes('unprinted') || q.includes('reversed') || q.includes('print')) {
    const unprinted = slips.filter((s) => s.printStatus === 'unprinted');
    const reversed = slips.filter((s) => s.printStatus === 'voided' || Boolean(s.reversedAt));
    return {
      title: 'Slip & Print Desk Overview',
      summary: `Total ${slips.length} slip(s) recorded: ${unprinted.length} unprinted and ${reversed.length} reversed/voided.`,
      appliedFilterLabel: `${filterNote} • slips registry`,
      metrics: [
        { label: 'Total Slips', value: String(slips.length) },
        { label: 'Unprinted', value: String(unprinted.length) },
        { label: 'Reversed / Voided', value: String(reversed.length) },
      ],
      links: [...unprinted.slice(0, 3), ...reversed.slice(0, 3)].map((s) => ({
        label: `${s.slipNumber} (${s.ticketId})`,
        to: '/slips',
        meta: `${s.customerAlias} • ${s.printStatus}`,
      })),
    };
  }

  if (q.includes('vehicle') || q.includes('customer') || q.includes('registry')) {
    return {
      title: 'Vehicle & Customer Registry',
      summary: `Currently tracking ${vehicles.length} active vehicle placeholder(s) and ${customers.length} active customer alias(es) in ${branchName}.`,
      appliedFilterLabel: `${filterNote} • active = true`,
      metrics: [
        { label: 'Active Vehicles', value: String(vehicles.length) },
        { label: 'Active Customers', value: String(customers.length) },
      ],
      links: [
        { label: 'Open Vehicle & Customer Registry', to: '/registry', meta: 'Manage vehicles, customers & materials' },
      ],
    };
  }

  return {
    title: 'Outside local assistant scope',
    summary:
      'I can only summarize verified counts and records stored locally in LEO WeighBridge (pending readings, net weight, discrepancy holds, client balances, shift variances, slips, and registry counts). I do not provide external AI predictions, live scale telemetry, pricing/tax advice, or safety certifications.',
    appliedFilterLabel: `${filterNote} • No matching rule for query`,
    metrics: [],
    links: [
      { label: 'Open Dashboard', to: '/', meta: 'Review live stored KPIs' },
      { label: 'Open Reports Centre', to: '/accounts?tab=reports', meta: 'Filter and export stored records' },
    ],
    abstained: true,
  };
}
