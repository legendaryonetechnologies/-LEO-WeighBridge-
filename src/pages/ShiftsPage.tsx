import React, { useMemo, useState } from 'react';
import { Plus, CheckCircle2, RotateCcw, Lock } from 'lucide-react';
import { useWeighBridgeStore } from '../store/useWeighBridgeStore';
import { hasPermission } from '../lib/permissions';
import { formatDateTime, formatINR } from '../lib/utils';
import type { ShiftRecord } from '../types/domain';
import { Button, Card, Field, Input, Modal, Select, StatusBadge, Textarea } from '../components/ui';

export function ShiftsPage() {
  const { db, openShift, closeShift, approveShift, addShiftAdjustment, reviewShiftAdjustment, addToast } = useWeighBridgeStore();
  const branchId = db.settings.activeBranchId;

  const [openModal, setOpenModal] = useState(false);
  const [closeTarget, setCloseTarget] = useState<ShiftRecord | null>(null);
  const [countedCash, setCountedCash] = useState('');
  const [closeReason, setCloseReason] = useState('');

  const [adjTarget, setAdjTarget] = useState<ShiftRecord | null>(null);
  const [adjForm, setAdjForm] = useState({ type: 'cash_correction' as const, amountDeltaInr: '', reason: '', ticketId: '' });

  const [newForm, setNewForm] = useState({
    branchId: branchId === 'ALL' ? db.branches[0]?.id ?? 'br-cbe' : branchId,
    operatorShiftLabel: 'Night Shift C (22:00–06:00)',
    operatorName: db.settings.activeOperatorName,
    openingCountInr: '1500',
    reason: '',
  });

  const canCreate = hasPermission(db.settings.activeRole, 'shifts', 'create');
  const canApprove = hasPermission(db.settings.activeRole, 'shifts', 'approve');

  const shifts = useMemo(
    () => db.shifts.filter((s) => branchId === 'ALL' || s.branchId === branchId),
    [db.shifts, branchId]
  );

  const handleOpenShift = (e: React.FormEvent) => {
    e.preventDefault();
    const res = openShift({
      branchId: newForm.branchId,
      operatorShiftLabel: newForm.operatorShiftLabel,
      operatorName: newForm.operatorName,
      openingCountInr: Number(newForm.openingCountInr) || 0,
      reason: newForm.reason,
    });
    if (!res.ok) {
      addToast({ type: 'error', title: 'Could not open shift', description: res.error });
      return;
    }
    addToast({ type: 'success', title: `Opened ${res.shift?.shiftCode}`, description: res.shift?.operatorShiftLabel });
    setOpenModal(false);
  };

  const handleCloseShift = (e: React.FormEvent) => {
    e.preventDefault();
    if (!closeTarget) return;
    const res = closeShift(closeTarget.id, Number(countedCash) || 0, closeReason);
    if (!res.ok) {
      addToast({ type: 'error', title: 'Close failed', description: res.error });
      return;
    }
    addToast({ type: 'success', title: `Shift ${closeTarget.shiftCode} closed`, description: 'Variance calculated and recorded in shift log.' });
    setCloseTarget(null);
  };

  const handleAddAdj = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjTarget || !adjForm.reason.trim()) return;
    addShiftAdjustment(adjTarget.id, {
      type: adjForm.type,
      amountDeltaInr: Number(adjForm.amountDeltaInr) || 0,
      reason: adjForm.reason.trim(),
      ticketId: adjForm.ticketId || undefined,
      requestedBy: db.settings.activeOperatorName,
    });
    addToast({ type: 'info', title: 'Adjustment submitted', description: `Pending supervisor review on ${adjTarget.shiftCode}.` });
    setAdjTarget(null);
    setAdjForm({ type: 'cash_correction', amountDeltaInr: '', reason: '', ticketId: '' });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)]">05. Shift & Adjustments</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Close and reconcile operator shifts, log cash variances and approve edit/reversal adjustments.
          </p>
        </div>
        {canCreate && (
          <Button size="sm" onClick={() => setOpenModal(true)}>
            <Plus className="w-3.5 h-3.5" /> Open New Shift
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4">
        {shifts.map((sh) => {
          const branch = db.branches.find((b) => b.id === sh.branchId);
          return (
            <Card key={sh.id} className="p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-extrabold text-base text-[var(--text-primary)]">{sh.shiftCode}</span>
                    <StatusBadge status={sh.status} />
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                    {sh.operatorShiftLabel} • <strong>{sh.operatorName}</strong> • {branch?.name}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                    Started: {formatDateTime(sh.startTime)} {sh.endTime ? `• Ended: ${formatDateTime(sh.endTime)}` : ''}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(sh.status === 'open' || sh.status === 'reopened') && canCreate && (
                    <Button
                      size="sm"
                      onClick={() => {
                        setCloseTarget(sh);
                        setCountedCash(String(sh.expectedCashInr));
                        setCloseReason('');
                      }}
                    >
                      <Lock className="w-3.5 h-3.5" /> Close & Reconcile
                    </Button>
                  )}
                  {sh.status === 'pending_approval' && canApprove && (
                    <>
                      <Button size="sm" variant="secondary" onClick={() => { approveShift(sh.id, 'approve', 'Approved by supervisor.'); addToast({ type: 'success', title: `Approved ${sh.shiftCode}` }); }}>
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve Closure
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => { approveShift(sh.id, 'reopen', 'Reopened for recount.'); addToast({ type: 'warning', title: `Reopened ${sh.shiftCode}` }); }}>
                        <RotateCcw className="w-3.5 h-3.5" /> Reopen
                      </Button>
                    </>
                  )}
                  {canCreate && (
                    <Button size="sm" variant="outline" onClick={() => setAdjTarget(sh)}>
                      + Adjustment
                    </Button>
                  )}
                </div>
              </div>

              {/* Financial Reconciliation Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-[var(--bg-subtle)]">
                  <div className="text-[10px] uppercase font-bold text-[var(--text-muted)]">Opening Count</div>
                  <div className="text-sm font-bold weight-readout mt-1">{formatINR(sh.openingCountInr)}</div>
                </div>
                <div className="p-3 rounded-lg bg-[var(--bg-subtle)]">
                  <div className="text-[10px] uppercase font-bold text-[var(--text-muted)]">Posted Tickets</div>
                  <div className="text-sm font-bold weight-readout mt-1">{sh.postedTicketIds.length}</div>
                </div>
                <div className="p-3 rounded-lg bg-[var(--bg-subtle)]">
                  <div className="text-[10px] uppercase font-bold text-[var(--text-muted)]">Cancelled / Rev.</div>
                  <div className="text-sm font-bold weight-readout mt-1">{sh.cancelledTicketIds.length}</div>
                </div>
                <div className="p-3 rounded-lg bg-[var(--bg-subtle)]">
                  <div className="text-[10px] uppercase font-bold text-[var(--text-muted)]">Expected Cash</div>
                  <div className="text-sm font-bold weight-readout mt-1">{formatINR(sh.expectedCashInr)}</div>
                </div>
                <div className="p-3 rounded-lg bg-[var(--bg-subtle)]">
                  <div className="text-[10px] uppercase font-bold text-[var(--text-muted)]">Counted Cash</div>
                  <div className="text-sm font-bold weight-readout mt-1">{formatINR(sh.countedCashInr)}</div>
                </div>
                <div className={`p-3 rounded-lg ${sh.varianceInr === 0 ? 'bg-emerald-50 dark:bg-emerald-950/40' : 'bg-red-50 dark:bg-red-950/40'}`}>
                  <div className="text-[10px] uppercase font-bold text-[var(--text-muted)]">Variance</div>
                  <div className={`text-sm font-extrabold weight-readout mt-1 ${sh.varianceInr === 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'}`}>
                    {formatINR(sh.varianceInr)}
                  </div>
                </div>
              </div>

              {sh.reason && <p className="text-xs text-[var(--text-secondary)]"><strong>Note / Reason:</strong> {sh.reason}</p>}

              {sh.adjustments.length > 0 && (
                <div className="border-t border-[var(--border-color)] pt-3 space-y-2">
                  <div className="text-[11px] font-bold uppercase text-[var(--text-muted)]">Shift Adjustments ({sh.adjustments.length})</div>
                  {sh.adjustments.map((adj) => (
                    <div key={adj.id} className="p-2.5 rounded-lg border border-[var(--border-color)] flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-semibold capitalize">{adj.type.replace('_', ' ')}</span>
                        {adj.ticketId && <span className="font-mono text-[var(--text-muted)] ml-1.5">({adj.ticketId})</span>}
                        <span className="ml-2 text-[var(--text-secondary)]">{adj.reason}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold">{formatINR(adj.amountDeltaInr)}</span>
                        <StatusBadge status={adj.status} />
                        {canApprove && adj.status === 'pending' && (
                          <>
                            <Button size="sm" variant="outline" onClick={() => reviewShiftAdjustment(sh.id, adj.id, 'approved')}>Approve</Button>
                            <Button size="sm" variant="ghost" onClick={() => reviewShiftAdjustment(sh.id, adj.id, 'rejected')}>Reject</Button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {/* Open Shift Modal */}
      <Modal open={openModal} onClose={() => setOpenModal(false)} title="Open Operator Shift">
        <form onSubmit={handleOpenShift} className="space-y-4">
          <Field label="Branch">
            <Select value={newForm.branchId} onChange={(e) => setNewForm({ ...newForm, branchId: e.target.value })}>
              {db.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </Field>
          <Field label="Shift Label" required><Input value={newForm.operatorShiftLabel} onChange={(e) => setNewForm({ ...newForm, operatorShiftLabel: e.target.value })} required /></Field>
          <Field label="Operator Name" required><Input value={newForm.operatorName} onChange={(e) => setNewForm({ ...newForm, operatorName: e.target.value })} required /></Field>
          <Field label="Opening Cash Count (INR)" required><Input type="number" min={0} value={newForm.openingCountInr} onChange={(e) => setNewForm({ ...newForm, openingCountInr: e.target.value })} required /></Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpenModal(false)}>Cancel</Button>
            <Button type="submit">Open Shift</Button>
          </div>
        </form>
      </Modal>

      {/* Close Shift Modal */}
      <Modal open={Boolean(closeTarget)} onClose={() => setCloseTarget(null)} title={`Close & Reconcile ${closeTarget?.shiftCode ?? ''}`} subtitle="If counted cash differs from expected cash, the shift is routed to Pending Approval.">
        <form onSubmit={handleCloseShift} className="space-y-4">
          <div className="p-4 rounded-xl bg-[#0f2342] text-white space-y-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-orange-400">
              Counted Cash in Drawer (INR) *
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={countedCash}
              onChange={(e) => setCountedCash(e.target.value)}
              required
              className="w-full rounded-lg bg-white/10 border border-white/20 px-4 py-2.5 text-3xl font-black weight-readout text-white focus:border-[#f97316] focus:outline-none"
            />
          </div>
          <Field label="Handover / Variance Reason">
            <Textarea value={closeReason} onChange={(e) => setCloseReason(e.target.value)} placeholder="Explain any variance or handover note..." />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCloseTarget(null)}>Cancel</Button>
            <Button type="submit">Submit Shift Closure</Button>
          </div>
        </form>
      </Modal>

      {/* Adjustment Modal */}
      <Modal open={Boolean(adjTarget)} onClose={() => setAdjTarget(null)} title={`Request Shift Adjustment — ${adjTarget?.shiftCode ?? ''}`}>
        <form onSubmit={handleAddAdj} className="space-y-4">
          <Field label="Amount Delta (INR, use negative for deduction)" required>
            <Input type="number" step="0.01" value={adjForm.amountDeltaInr} onChange={(e) => setAdjForm({ ...adjForm, amountDeltaInr: e.target.value })} placeholder="-50" required />
          </Field>
          <Field label="Related Ticket ID (optional)">
            <Input value={adjForm.ticketId} onChange={(e) => setAdjForm({ ...adjForm, ticketId: e.target.value })} placeholder="WB-2612-001" />
          </Field>
          <Field label="Reason" required>
            <Textarea value={adjForm.reason} onChange={(e) => setAdjForm({ ...adjForm, reason: e.target.value })} required />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setAdjTarget(null)}>Cancel</Button>
            <Button type="submit">Submit Request</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
