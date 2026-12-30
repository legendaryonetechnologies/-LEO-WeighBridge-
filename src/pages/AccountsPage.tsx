import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, Printer, IndianRupee, Search } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { useWeighBridgeStore } from '../store/useWeighBridgeStore';
import { hasPermission } from '../lib/permissions';
import { exportToCsv, exportToExcel } from '../lib/exporters';
import { convertFromKg } from '../lib/calculations';
import { formatDateShort, formatINR, roundMoney } from '../lib/utils';
import type { AccountLedgerEntry } from '../types/domain';
import { Button, Card, EmptyState, Field, Input, Modal, Select, StatusBadge } from '../components/ui';

export function AccountsPage() {
  const { db, recordCustomerPayment, addToast } = useWeighBridgeStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'reports' ? 'reports' : 'ledger';
  const [tab, setTab] = useState<'ledger' | 'reports'>(initialTab);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [payTarget, setPayTarget] = useState<AccountLedgerEntry | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payLabel, setPayLabel] = useState('Cash Receipt (Demo)');

  // Report filters
  const [groupBy, setGroupBy] = useState<'material' | 'vehicle' | 'customer'>('material');
  const branchId = db.settings.activeBranchId;
  const canEdit = hasPermission(db.settings.activeRole, 'accounts', 'edit');
  const canExport = hasPermission(db.settings.activeRole, 'accounts', 'export');

  const switchTab = (next: 'ledger' | 'reports') => {
    setTab(next);
    setSearchParams(next === 'reports' ? { tab: 'reports' } : {}, { replace: true });
  };

  const filteredLedger = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.ledger.filter((l) => {
      if (branchId !== 'ALL' && l.branchId !== branchId) return false;
      if (statusFilter !== 'ALL' && l.status !== statusFilter) return false;
      if (!q) return true;
      return `${l.entryRef} ${l.customerAlias} ${l.ticketId ?? ''} ${l.materialLabel} ${l.vehiclePlaceholder}`.toLowerCase().includes(q);
    });
  }, [db.ledger, branchId, statusFilter, search]);

  const totals = useMemo(() => {
    const valid = filteredLedger.filter((l) => l.status !== 'voided');
    const fees = roundMoney(valid.reduce((s, l) => s + l.feeInr, 0));
    const paid = roundMoney(valid.reduce((s, l) => s + l.paymentInr, 0));
    const tax = roundMoney(valid.reduce((s, l) => s + l.taxAmountInr, 0));
    return { fees, paid, tax, receivables: roundMoney(fees - paid) };
  }, [filteredLedger]);

  // Report breakdown
  const reportRows = useMemo(() => {
    const validTickets = db.tickets.filter(
      (t) =>
        !t.archived &&
        (branchId === 'ALL' || t.branchId === branchId) &&
        typeof t.netKg === 'number' &&
        !['cancelled', 'reversed'].includes(t.status)
    );
    const map = new Map<string, { group: string; tickets: number; grossKg: number; tareKg: number; netKg: number; chargeInr: number }>();
    for (const t of validTickets) {
      const key =
        groupBy === 'material' ? t.materialLabel : groupBy === 'vehicle' ? t.vehiclePlaceholder : t.customerAlias;
      const slip = db.slips.find((s) => s.ticketRecordId === t.id && s.printStatus !== 'voided');
      const existing = map.get(key) ?? { group: key, tickets: 0, grossKg: 0, tareKg: 0, netKg: 0, chargeInr: 0 };
      existing.tickets += 1;
      existing.grossKg += t.grossKg ?? 0;
      existing.tareKg += t.tareKg ?? 0;
      existing.netKg += t.netKg ?? 0;
      existing.chargeInr = roundMoney(existing.chargeInr + (slip?.totalChargeInr ?? 0));
      map.set(key, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.netKg - a.netKg);
  }, [db.tickets, db.slips, branchId, groupBy]);

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    const res = recordCustomerPayment(payTarget.id, Number(payAmount) || 0, payLabel);
    if (!res.ok) {
      addToast({ type: 'error', title: 'Payment error', description: res.error });
      return;
    }
    addToast({ type: 'success', title: 'Payment posted locally', description: `${formatINR(Number(payAmount))} recorded on ${payTarget.entryRef}` });
    setPayTarget(null);
  };

  const exportLedger = (format: 'csv' | 'xlsx') => {
    const rows = filteredLedger.map((l) => ({
      Reference: l.entryRef,
      Date: l.date,
      Period: l.period,
      Customer: l.customerAlias,
      Ticket: l.ticketId ?? '',
      Material: l.materialLabel,
      Vehicle: l.vehiclePlaceholder,
      FeeINR: l.feeInr,
      PaidINR: l.paymentInr,
      ReceivableINR: l.status === 'voided' ? 0 : roundMoney(l.feeInr - l.paymentInr),
      PaymentLabel: l.paymentLabel,
      Status: l.status,
    }));
    if (format === 'csv') exportToCsv(rows, 'leo-weighbridge-ledger.csv');
    else exportToExcel(rows, 'leo-weighbridge-ledger.xlsx', 'Ledger');
    addToast({ type: 'success', title: `Exported ${rows.length} ledger row(s)` });
  };

  const exportReport = (format: 'csv' | 'xlsx') => {
    const rows = reportRows.map((r) => ({
      Group: r.group,
      Tickets: r.tickets,
      GrossMT: convertFromKg(r.grossKg, 'MT'),
      TareMT: convertFromKg(r.tareKg, 'MT'),
      NetMT: convertFromKg(r.netKg, 'MT'),
      ChargeINR: r.chargeInr,
    }));
    if (format === 'csv') exportToCsv(rows, `leo-weighbridge-report-${groupBy}.csv`);
    else exportToExcel(rows, `leo-weighbridge-report-${groupBy}.xlsx`, 'Report');
    addToast({ type: 'success', title: `Exported ${rows.length} summary row(s)` });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)]">06. Accounts & Reports</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Client receivables ledger, demo payment tracking, GST-style summary and printable reports.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="inline-flex rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-1">
            <button onClick={() => switchTab('ledger')} className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${tab === 'ledger' ? 'bg-[#0f2342] text-white' : 'text-[var(--text-secondary)]'}`}>
              Accounts Ledger
            </button>
            <button onClick={() => switchTab('reports')} className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${tab === 'reports' ? 'bg-[#0f2342] text-white' : 'text-[var(--text-secondary)]'}`}>
              Report Centre
            </button>
          </div>
          {canExport && (
            <>
              <Button size="sm" variant="outline" onClick={() => (tab === 'ledger' ? exportLedger('csv') : exportReport('csv'))}>
                <Download className="w-3.5 h-3.5" /> CSV
              </Button>
              <Button size="sm" variant="outline" onClick={() => (tab === 'ledger' ? exportLedger('xlsx') : exportReport('xlsx'))}>
                <Download className="w-3.5 h-3.5" /> Excel
              </Button>
              <Button size="sm" variant="secondary" onClick={() => window.print()}>
                <Printer className="w-3.5 h-3.5" /> Print
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-4">
          <div className="text-[11px] font-semibold text-[var(--text-muted)] uppercase">Total Billed Fees</div>
          <div className="text-xl font-extrabold weight-readout mt-1">{formatINR(totals.fees, db.settings.currencySymbol)}</div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] font-semibold text-[var(--text-muted)] uppercase">Payments Recorded</div>
          <div className="text-xl font-extrabold weight-readout text-emerald-700 dark:text-emerald-400 mt-1">{formatINR(totals.paid, db.settings.currencySymbol)}</div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] font-semibold text-[var(--text-muted)] uppercase">Receivables Due</div>
          <div className="text-xl font-extrabold weight-readout text-[#ea580c] dark:text-orange-400 mt-1">{formatINR(totals.receivables, db.settings.currencySymbol)}</div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] font-semibold text-[var(--text-muted)] uppercase">{db.settings.taxLabel} Snapshot</div>
          <div className="text-xl font-extrabold weight-readout mt-1">{formatINR(totals.tax, db.settings.currencySymbol)}</div>
        </Card>
      </div>

      {tab === 'ledger' ? (
        <>
          <div className="flex flex-wrap items-center gap-2 no-print">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-[var(--text-muted)]" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search invoice, customer, ticket..." className="pl-8 w-64 py-1.5 text-xs" />
            </div>
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-36 py-1.5 text-xs">
              <option value="ALL">All States</option>
              <option value="unpaid">Unpaid</option>
              <option value="partial">Partial</option>
              <option value="paid">Paid</option>
              <option value="voided">Voided</option>
            </Select>
          </div>

          <Card className="overflow-hidden">
            {filteredLedger.length === 0 ? (
              <EmptyState title="No ledger entries match" description="Issue a slip with invoicing enabled or clear filters." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-[var(--bg-subtle)] text-[var(--text-muted)] uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="text-left px-4 py-3 font-bold">Ref / Date</th>
                      <th className="text-left px-4 py-3 font-bold">Customer</th>
                      <th className="text-left px-4 py-3 font-bold">Ticket / Material</th>
                      <th className="text-right px-4 py-3 font-bold">Fee</th>
                      <th className="text-right px-4 py-3 font-bold">Paid</th>
                      <th className="text-right px-4 py-3 font-bold">Receivable</th>
                      <th className="text-left px-4 py-3 font-bold">Payment Label</th>
                      <th className="text-left px-4 py-3 font-bold">Status</th>
                      <th className="text-right px-4 py-3 font-bold no-print">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-color)]">
                    {filteredLedger.map((l) => {
                      const due = l.status === 'voided' ? 0 : roundMoney(l.feeInr - l.paymentInr);
                      return (
                        <tr key={l.id} className="hover:bg-[var(--bg-subtle)]/40">
                          <td className="px-4 py-3">
                            <div className="font-mono font-bold">{l.entryRef}</div>
                            <div className="text-[11px] text-[var(--text-muted)]">{formatDateShort(l.date)} ({l.period})</div>
                          </td>
                          <td className="px-4 py-3 font-semibold">{l.customerAlias}</td>
                          <td className="px-4 py-3">
                            <div className="font-mono">{l.ticketId ?? '—'} • {l.vehiclePlaceholder}</div>
                            <div className="text-[11px] text-[var(--text-muted)]">{l.materialLabel}</div>
                          </td>
                          <td className="px-4 py-3 text-right font-mono">{formatINR(l.feeInr)}</td>
                          <td className="px-4 py-3 text-right font-mono text-emerald-700 dark:text-emerald-400">{formatINR(l.paymentInr)}</td>
                          <td className="px-4 py-3 text-right font-mono font-bold text-[#ea580c] dark:text-orange-400">{formatINR(due)}</td>
                          <td className="px-4 py-3 text-[11px]">{l.paymentLabel}</td>
                          <td className="px-4 py-3"><StatusBadge status={l.status} /></td>
                          <td className="px-4 py-3 text-right no-print">
                            {canEdit && l.status !== 'paid' && l.status !== 'voided' && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setPayTarget(l);
                                  setPayAmount(String(due));
                                  setPayLabel('Cash Receipt (Demo)');
                                }}
                              >
                                <IndianRupee className="w-3 h-3" /> Receive
                              </Button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 no-print">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Group Breakdown By:</span>
              <Select value={groupBy} onChange={(e) => setGroupBy(e.target.value as typeof groupBy)} className="w-40 py-1.5 text-xs">
                <option value="material">Material</option>
                <option value="vehicle">Vehicle</option>
                <option value="customer">Customer</option>
              </Select>
            </div>
          </div>

          <Card className="p-4">
            <h2 className="text-sm font-bold mb-3 capitalize">Net Tonnage Breakdown by {groupBy} (MT)</h2>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={reportRows.map((r) => ({ name: r.group.slice(0, 18), mt: convertFromKg(r.netKg, 'MT') }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                  <Tooltip />
                  <Bar dataKey="mt" name="Net Weight (MT)" fill="#f97316" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[var(--bg-subtle)] text-[var(--text-muted)] uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="text-left px-4 py-3 font-bold capitalize">{groupBy}</th>
                    <th className="text-right px-4 py-3 font-bold">Tickets</th>
                    <th className="text-right px-4 py-3 font-bold">Total Gross (MT)</th>
                    <th className="text-right px-4 py-3 font-bold">Total Tare (MT)</th>
                    <th className="text-right px-4 py-3 font-bold">Total Net (MT)</th>
                    <th className="text-right px-4 py-3 font-bold">Slips Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-color)]">
                  {reportRows.map((r) => (
                    <tr key={r.group} className="hover:bg-[var(--bg-subtle)]/40">
                      <td className="px-4 py-3 font-semibold">{r.group}</td>
                      <td className="px-4 py-3 text-right font-mono">{r.tickets}</td>
                      <td className="px-4 py-3 text-right font-mono">{convertFromKg(r.grossKg, 'MT').toFixed(3)}</td>
                      <td className="px-4 py-3 text-right font-mono">{convertFromKg(r.tareKg, 'MT').toFixed(3)}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-[#ea580c] dark:text-orange-400">{convertFromKg(r.netKg, 'MT').toFixed(3)}</td>
                      <td className="px-4 py-3 text-right font-mono font-semibold">{formatINR(r.chargeInr)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* Receive Payment Modal */}
      <Modal open={Boolean(payTarget)} onClose={() => setPayTarget(null)} title={`Record Local Payment — ${payTarget?.entryRef ?? ''}`} subtitle="Demo ledger receipt only — no real payment gateway is connected.">
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <Field label="Amount Received (INR)" required>
            <Input type="number" min="0.01" step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} required />
          </Field>
          <Field label="Payment Method Label" required>
            <Select value={payLabel} onChange={(e) => setPayLabel(e.target.value)}>
              <option value="Cash Receipt (Demo)">Cash Receipt (Demo)</option>
              <option value="UPI Ref (Demo)">UPI Ref (Demo)</option>
              <option value="NEFT Demo Ref">NEFT Demo Ref</option>
              <option value="Credit Adjustment (Demo)">Credit Adjustment (Demo)</option>
            </Select>
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setPayTarget(null)}>Cancel</Button>
            <Button type="submit">Post Payment</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
