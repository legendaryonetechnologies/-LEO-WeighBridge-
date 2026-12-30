import React, { useMemo, useState } from 'react';
import { FileCheck2, Printer, RotateCcw, Search, History, Plus } from 'lucide-react';
import { useWeighBridgeStore } from '../store/useWeighBridgeStore';
import { calculateSlipCharge, formatWeight } from '../lib/calculations';
import { hasPermission } from '../lib/permissions';
import { formatDateTime, formatINR } from '../lib/utils';
import type { WeightSlip } from '../types/domain';
import { Button, Card, EmptyState, Field, Input, Modal, Select, StatusBadge, Textarea } from '../components/ui';
import { SlipPrintView } from '../components/shared/SlipPrintView';

export function SlipsPage() {
  const { db, issueSlipFromTicket, reverseSlip, addToast } = useWeighBridgeStore();
  const [search, setSearch] = useState('');
  const [printFilter, setPrintFilter] = useState('ALL');
  const [issueOpen, setIssueOpen] = useState(false);
  const [printSlip, setPrintSlip] = useState<WeightSlip | null>(null);
  const [reverseTarget, setReverseTarget] = useState<WeightSlip | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [versionSlip, setVersionSlip] = useState<WeightSlip | null>(null);

  const canCreate = hasPermission(db.settings.activeRole, 'slips', 'create');
  const canApprove = hasPermission(db.settings.activeRole, 'slips', 'approve');
  const branchId = db.settings.activeBranchId;

  const readyTickets = useMemo(
    () =>
      db.tickets.filter(
        (t) =>
          !t.archived &&
          (branchId === 'ALL' || t.branchId === branchId) &&
          t.status === 'net_calculated'
      ),
    [db.tickets, branchId]
  );

  const [form, setForm] = useState({
    ticketRecordId: readyTickets[0]?.id ?? '',
    rateMode: 'per_weighment' as 'per_weighment' | 'per_mt',
    rateInr: String(db.settings.defaultWeighmentRateInr),
    discountInr: '0',
    taxRatePercent: String(db.settings.defaultTaxRatePercent),
    sourceLabel: '',
    destinationLabel: '',
    postInvoiceNow: true,
  });
  const [formError, setFormError] = useState<string | null>(null);

  const filteredSlips = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.slips.filter((s) => {
      if (branchId !== 'ALL' && s.branchId !== branchId) return false;
      if (printFilter !== 'ALL' && s.printStatus !== printFilter) return false;
      if (!q) return true;
      return `${s.slipNumber} ${s.ticketId} ${s.customerAlias} ${s.vehiclePlaceholder} ${s.invoiceReference} ${s.materialLabel}`.toLowerCase().includes(q);
    });
  }, [db.slips, branchId, printFilter, search]);

  const selectedReadyTicket = db.tickets.find((t) => t.id === (form.ticketRecordId || readyTickets[0]?.id));
  const chargePreview = selectedReadyTicket?.netKg
    ? calculateSlipCharge({
        netKg: selectedReadyTicket.netKg,
        rateMode: form.rateMode,
        rateInr: Number(form.rateInr) || 0,
        discountInr: Number(form.discountInr) || 0,
        taxRatePercent: Number(form.taxRatePercent) || 0,
      })
    : null;

  const handleIssue = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const ticketId = form.ticketRecordId || readyTickets[0]?.id;
    if (!ticketId) {
      setFormError('Select a net-calculated ticket to issue a slip.');
      return;
    }
    const res = issueSlipFromTicket({
      ticketRecordId: ticketId,
      rateMode: form.rateMode,
      rateInr: Number(form.rateInr) || 0,
      discountInr: Number(form.discountInr) || 0,
      taxRatePercent: Number(form.taxRatePercent) || 0,
      sourceLabel: form.sourceLabel || undefined,
      destinationLabel: form.destinationLabel || undefined,
      postInvoiceNow: form.postInvoiceNow,
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Failed to issue slip.');
      return;
    }
    addToast({
      type: 'success',
      title: `Immutable slip ${res.slip?.slipNumber} issued`,
      description: `Invoice ref: ${res.slip?.invoiceReference}`,
    });
    setIssueOpen(false);
    if (res.slip) setPrintSlip(res.slip);
  };

  const handleReverse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reverseTarget) return;
    const res = reverseSlip(reverseTarget.id, reverseReason);
    if (!res.ok) {
      addToast({ type: 'error', title: 'Reversal failed', description: res.error });
      return;
    }
    addToast({ type: 'warning', title: `Slip ${reverseTarget.slipNumber} reversed`, description: 'Version v2 recorded in audit history.' });
    setReverseTarget(null);
    setReverseReason('');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)]">04. Slip & Transaction Desk</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Unique immutable reviewed slips with version history, reversal audit trail and demo watermark.
          </p>
        </div>
        {canCreate && (
          <Button
            size="sm"
            onClick={() => {
              setFormError(null);
              setForm((f) => ({ ...f, ticketRecordId: readyTickets[0]?.id ?? '' }));
              setIssueOpen(true);
            }}
            disabled={readyTickets.length === 0}
          >
            <Plus className="w-3.5 h-3.5" /> Issue Slip ({readyTickets.length} Ready)
          </Button>
        )}
      </div>

      {readyTickets.length > 0 && (
        <Card className="p-3.5 border-l-4 border-l-[#f97316] flex flex-wrap items-center justify-between gap-2 text-xs">
          <span>
            <strong>{readyTickets.length} ticket(s)</strong> have calculated net weights ready for slip approval & billing:{' '}
            <span className="font-mono text-[#ea580c] dark:text-orange-400">
              {readyTickets.map((t) => t.ticketId).join(', ')}
            </span>
          </span>
          {canCreate && (
            <Button size="sm" variant="outline" onClick={() => setIssueOpen(true)}>
              <FileCheck2 className="w-3.5 h-3.5" /> Review & Issue
            </Button>
          )}
        </Card>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-[var(--text-muted)]" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search slip, ticket, invoice..." className="pl-8 w-64 py-1.5 text-xs" />
        </div>
        <Select value={printFilter} onChange={(e) => setPrintFilter(e.target.value)} className="w-40 py-1.5 text-xs">
          <option value="ALL">All Print States</option>
          <option value="unprinted">Unprinted</option>
          <option value="printed">Printed</option>
          <option value="reprinted">Reprinted</option>
          <option value="voided">Voided / Reversed</option>
        </Select>
      </div>

      {/* Slips Table */}
      <Card className="overflow-hidden">
        {filteredSlips.length === 0 ? (
          <EmptyState title="No slips found" description="Issue a slip from a ticket with calculated net weight." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[var(--bg-subtle)] text-[var(--text-muted)] uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="text-left px-4 py-3 font-bold">Slip No.</th>
                  <th className="text-left px-4 py-3 font-bold">Ticket</th>
                  <th className="text-left px-4 py-3 font-bold">Customer & Vehicle</th>
                  <th className="text-left px-4 py-3 font-bold">Route</th>
                  <th className="text-left px-4 py-3 font-bold">Invoice Ref</th>
                  <th className="text-right px-4 py-3 font-bold">Net Qty</th>
                  <th className="text-right px-4 py-3 font-bold">Total Charge</th>
                  <th className="text-left px-4 py-3 font-bold">Print Status</th>
                  <th className="text-right px-4 py-3 font-bold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {filteredSlips.map((s) => (
                  <tr key={s.id} className="hover:bg-[var(--bg-subtle)]/40">
                    <td className="px-4 py-3">
                      <div className="font-mono font-bold text-[var(--text-primary)]">{s.slipNumber}</div>
                      <div className="text-[10px] text-[var(--text-muted)]">v{s.version} • {s.immutable ? 'Immutable' : 'Draft'}</div>
                    </td>
                    <td className="px-4 py-3 font-mono">{s.ticketId}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold">{s.customerAlias}</div>
                      <div className="text-[11px] text-[var(--text-muted)] font-mono">{s.vehiclePlaceholder} • {s.materialLabel}</div>
                    </td>
                    <td className="px-4 py-3 text-[11px] text-[var(--text-secondary)]">
                      {s.sourceLabel} → {s.destinationLabel}
                    </td>
                    <td className="px-4 py-3 font-mono">{s.invoiceReference}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold">{formatWeight(s.netKg, s.unit)}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold">{formatINR(s.totalChargeInr, db.settings.currencySymbol)}</td>
                    <td className="px-4 py-3"><StatusBadge status={s.printStatus} /></td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                      <Button size="sm" variant="ghost" onClick={() => setVersionSlip(s)} title="Version history">
                        <History className="w-3.5 h-3.5" />
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setPrintSlip(s)}>
                        <Printer className="w-3.5 h-3.5" /> View / Print
                      </Button>
                      {canApprove && s.printStatus !== 'voided' && (
                        <Button size="sm" variant="ghost" onClick={() => { setReverseTarget(s); setReverseReason(''); }} title="Reverse slip">
                          <RotateCcw className="w-3.5 h-3.5 text-red-500" />
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Issue Slip Modal */}
      <Modal open={issueOpen} onClose={() => setIssueOpen(false)} title="Approve & Issue Immutable Weight Slip" subtitle="Creates a locked slip snapshot and optionally posts an invoice to the client ledger.">
        <form onSubmit={handleIssue} className="space-y-4">
          {formError && <div className="p-3 rounded-lg bg-red-50 text-red-700 text-xs">{formError}</div>}
          <Field label="Select Ready Ticket" required>
            <Select value={form.ticketRecordId || readyTickets[0]?.id || ''} onChange={(e) => setForm({ ...form, ticketRecordId: e.target.value })}>
              {readyTickets.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.ticketId} — {t.vehiclePlaceholder} ({t.customerAlias}) • Net: {formatWeight(t.netKg, t.unit)}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Rate Mode">
              <Select value={form.rateMode} onChange={(e) => setForm({ ...form, rateMode: e.target.value as 'per_weighment' | 'per_mt' })}>
                <option value="per_weighment">Per Weighment</option>
                <option value="per_mt">Per MT</option>
              </Select>
            </Field>
            <Field label="Rate (INR)" required>
              <Input type="number" min={0} step="0.01" value={form.rateInr} onChange={(e) => setForm({ ...form, rateInr: e.target.value })} required />
            </Field>
            <Field label={`${db.settings.taxLabel} %`}>
              <Input type="number" min={0} max={50} step="0.5" value={form.taxRatePercent} onChange={(e) => setForm({ ...form, taxRatePercent: e.target.value })} />
            </Field>
            <Field label="Discount (INR)">
              <Input type="number" min={0} step="0.01" value={form.discountInr} onChange={(e) => setForm({ ...form, discountInr: e.target.value })} />
            </Field>
            <Field label="Source Override">
              <Input value={form.sourceLabel} onChange={(e) => setForm({ ...form, sourceLabel: e.target.value })} placeholder={selectedReadyTicket?.sourceLabel} />
            </Field>
            <Field label="Destination Override">
              <Input value={form.destinationLabel} onChange={(e) => setForm({ ...form, destinationLabel: e.target.value })} placeholder={selectedReadyTicket?.destinationLabel} />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input type="checkbox" checked={form.postInvoiceNow} onChange={(e) => setForm({ ...form, postInvoiceNow: e.target.checked })} />
            <span>Automatically post invoice to <strong>Accounts Ledger</strong> on issue</span>
          </label>
          {chargePreview && (
            <div className="p-3.5 rounded-lg bg-[var(--bg-subtle)] text-xs space-y-1 tabular-nums">
              <div className="flex justify-between"><span>Subtotal:</span><span>{formatINR(chargePreview.subtotalInr)}</span></div>
              {chargePreview.discountInr > 0 && <div className="flex justify-between text-emerald-600"><span>Discount:</span><span>-{formatINR(chargePreview.discountInr)}</span></div>}
              <div className="flex justify-between"><span>{db.settings.taxLabel} ({form.taxRatePercent}%):</span><span>{formatINR(chargePreview.taxAmountInr)}</span></div>
              <div className="flex justify-between font-bold text-sm border-t border-[var(--border-color)] pt-1"><span>Total Charge:</span><span>{formatINR(chargePreview.totalChargeInr)}</span></div>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setIssueOpen(false)}>Cancel</Button>
            <Button type="submit">Approve & Issue Slip</Button>
          </div>
        </form>
      </Modal>

      {/* Print / Preview Modal */}
      <Modal open={Boolean(printSlip)} onClose={() => setPrintSlip(null)} title={`Slip Preview — ${printSlip?.slipNumber ?? ''}`} size="xl">
        {printSlip && <SlipPrintView slip={printSlip} />}
      </Modal>

      {/* Reversal Modal */}
      <Modal open={Boolean(reverseTarget)} onClose={() => setReverseTarget(null)} title={`Reverse Slip ${reverseTarget?.slipNumber ?? ''}`} subtitle="Creates a new reversed version and voids the linked ledger entry. Original record is retained for audit.">
        <form onSubmit={handleReverse} className="space-y-4">
          <Field label="Mandatory Reversal Reason" required>
            <Textarea value={reverseReason} onChange={(e) => setReverseReason(e.target.value)} placeholder="Explain why this immutable slip is being reversed..." required />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setReverseTarget(null)}>Cancel</Button>
            <Button type="submit" variant="danger">Confirm Reversal</Button>
          </div>
        </form>
      </Modal>

      {/* Version History Modal */}
      <Modal open={Boolean(versionSlip)} onClose={() => setVersionSlip(null)} title={`Version History — ${versionSlip?.slipNumber ?? ''}`}>
        {versionSlip && (
          <div className="space-y-2.5 text-xs">
            {versionSlip.versions.map((v) => (
              <div key={v.version} className="p-3 rounded-lg border border-[var(--border-color)] flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold">Version v{v.version} — {v.reason}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">By {v.actorName} • {formatDateTime(v.savedAt)}</div>
                </div>
                <div className="text-right space-y-1">
                  <StatusBadge status={v.status} />
                  <div className="font-mono font-bold">{formatINR(v.chargeInr)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
