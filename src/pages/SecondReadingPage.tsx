import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, ArrowRight, Scale, ShieldAlert } from 'lucide-react';
import { useWeighBridgeStore } from '../store/useWeighBridgeStore';
import { calculateNetWeight, formatWeight } from '../lib/calculations';
import { hasPermission } from '../lib/permissions';
import type { ReadingType, WeightUnit } from '../types/domain';
import { Button, Card, EmptyState, Field, Input, Select, StatusBadge, Textarea } from '../components/ui';
import { TicketPipelineBar, TicketTimelineList } from '../components/shared/TicketTimeline';

export function SecondReadingPage() {
  const { db, recordSecondReading, reviewDiscrepancyHold, addToast } = useWeighBridgeStore();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const branchId = db.settings.activeBranchId;
  const eligibleTickets = useMemo(
    () =>
      db.tickets.filter(
        (t) =>
          !t.archived &&
          (branchId === 'ALL' || t.branchId === branchId) &&
          ['pending_second_reading', 'discrepancy_hold', 'net_calculated'].includes(t.status)
      ),
    [db.tickets, branchId]
  );

  const initialTicketId = searchParams.get('ticket') ?? eligibleTickets[0]?.id ?? '';
  const [selectedId, setSelectedId] = useState(initialTicketId);
  const selectedTicket = db.tickets.find((t) => t.id === selectedId) ?? eligibleTickets[0] ?? null;

  const [secondInputKg, setSecondInputKg] = useState(
    selectedTicket?.secondReadingKg ? String(selectedTicket.secondReadingKg) : ''
  );
  const [readingType, setReadingType] = useState<ReadingType>(selectedTicket?.readingType ?? 'gross_first');
  const [unit, setUnit] = useState<WeightUnit>(selectedTicket?.unit ?? db.settings.defaultUnit);
  const [note, setNote] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const canApprove = hasPermission(db.settings.activeRole, 'second_reading', 'approve');
  const vehicle = selectedTicket ? db.vehicles.find((v) => v.id === selectedTicket.vehicleId) : undefined;

  const handleSelectTicket = (id: string) => {
    setSelectedId(id);
    setError(null);
    const t = db.tickets.find((x) => x.id === id);
    if (t) {
      setReadingType(t.readingType);
      setUnit(t.unit);
      setSecondInputKg(t.secondReadingKg ? String(t.secondReadingKg) : '');
    }
  };

  // Live arithmetic preview
  const preview = useMemo(() => {
    if (!selectedTicket || !secondInputKg.trim()) return null;
    const val = Number(secondInputKg);
    return calculateNetWeight({
      readingType,
      firstReadingKg: selectedTicket.firstReadingKg,
      secondReadingKg: val,
      maxGrossKg: vehicle?.maxGrossKg ?? 80000,
      defaultTareKg: vehicle?.defaultTareKg,
      tolerancePercent: db.settings.discrepancyTolerancePercent,
    });
  }, [selectedTicket, secondInputKg, readingType, vehicle, db.settings.discrepancyTolerancePercent]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket) return;
    setError(null);
    const val = Number(secondInputKg);
    const res = recordSecondReading({
      ticketRecordId: selectedTicket.id,
      secondReadingKg: val,
      readingType,
      unit,
      note,
    });
    if (!res.ok) {
      setError(res.error ?? 'Could not record second reading.');
      return;
    }
    if (res.ticket?.status === 'discrepancy_hold') {
      addToast({
        type: 'warning',
        title: `${selectedTicket.ticketId} placed on Discrepancy Hold`,
        description: res.ticket.discrepancyReason,
      });
    } else {
      addToast({
        type: 'success',
        title: `Net weight calculated for ${selectedTicket.ticketId}`,
        description: formatWeight(res.ticket?.netKg, unit),
      });
    }
  };

  const handleHoldDecision = (decision: 'approve' | 'reject') => {
    if (!selectedTicket) return;
    const res = reviewDiscrepancyHold(selectedTicket.id, decision, reviewNote);
    if (res.ok) {
      addToast({
        type: decision === 'approve' ? 'success' : 'warning',
        title: decision === 'approve' ? 'Discrepancy hold cleared' : 'Ticket rejected & cancelled',
        description: selectedTicket.ticketId,
      });
      setReviewNote('');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-[var(--text-primary)]">03. Second Reading & Net Weight</h1>
        <p className="text-xs text-[var(--text-muted)]">
          Require nonnegative values and Gross ≥ Tare with full arithmetic explanation. Manual demo entry — no certification implied.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Queue Selector */}
        <Card className="lg:col-span-4 overflow-hidden flex flex-col max-h-[75vh]">
          <div className="px-4 py-3 border-b border-[var(--border-color)] bg-[var(--bg-subtle)]">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Select Ticket ({eligibleTickets.length})
            </h2>
          </div>
          <div className="divide-y divide-[var(--border-color)] overflow-y-auto flex-1">
            {eligibleTickets.length === 0 ? (
              <EmptyState
                title="No pending tickets"
                description="All weighment tickets are completed or cancelled. Create a new first reading in the queue."
                action={<Button size="sm" onClick={() => navigate('/queue?new=1')}>New 1st Reading</Button>}
              />
            ) : (
              eligibleTickets.map((t) => {
                const active = selectedTicket?.id === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => handleSelectTicket(t.id)}
                    className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-orange-50 dark:bg-orange-950/30 border-l-4 border-l-[#f97316]'
                        : 'hover:bg-[var(--bg-subtle)]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-xs text-[var(--text-primary)]">{t.ticketId}</span>
                      <StatusBadge status={t.status} />
                    </div>
                    <div className="text-xs font-semibold mt-1">{t.vehiclePlaceholder} • {t.materialLabel}</div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5 flex justify-between">
                      <span>{t.customerAlias}</span>
                      <span className="font-mono">{t.firstReadingKg.toLocaleString('en-IN')} kg 1st</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </Card>

        {/* Right Split Entry Workbench */}
        <div className="lg:col-span-8 space-y-4">
          {!selectedTicket ? (
            <Card className="p-8">
              <EmptyState
                title="Select a ticket to weigh"
                description="Choose a ticket from the left list to enter its second reading and compute Net Weight."
              />
            </Card>
          ) : (
            <>
              <Card className="p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-extrabold font-mono text-[var(--text-primary)]">{selectedTicket.ticketId}</h2>
                      <StatusBadge status={selectedTicket.status} />
                    </div>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      {selectedTicket.vehiclePlaceholder} ({vehicle?.typeLabel ?? 'Vehicle'}) • {selectedTicket.customerAlias} • {selectedTicket.materialLabel}
                    </p>
                  </div>
                  {selectedTicket.status === 'net_calculated' && (
                    <Button size="sm" onClick={() => navigate('/slips')}>
                      Proceed to Issue Slip <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </div>

                <TicketPipelineBar ticket={selectedTicket} />

                {/* Discrepancy Hold Review Panel */}
                {selectedTicket.status === 'discrepancy_hold' && (
                  <div className="p-4 rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 space-y-3">
                    <div className="flex items-start gap-2 text-red-800 dark:text-red-300">
                      <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wide">Discrepancy Hold — Supervisor Review Required</div>
                        <p className="text-xs mt-0.5">{selectedTicket.discrepancyReason}</p>
                      </div>
                    </div>
                    {canApprove ? (
                      <div className="space-y-2">
                        <Input
                          value={reviewNote}
                          onChange={(e) => setReviewNote(e.target.value)}
                          placeholder="Enter supervisor approval or rejection reason..."
                          className="bg-white dark:bg-slate-900"
                        />
                        <div className="flex gap-2">
                          <Button size="sm" variant="secondary" onClick={() => handleHoldDecision('approve')}>
                            <CheckCircle2 className="w-3.5 h-3.5" /> Approve & Clear Hold
                          </Button>
                          <Button size="sm" variant="danger" onClick={() => handleHoldDecision('reject')}>
                            Reject & Cancel Ticket
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-red-700 dark:text-red-300">
                        Switch demo role to <strong>Supervisor</strong> or <strong>Admin</strong> to clear this hold.
                      </p>
                    )}
                  </div>
                )}

                <form onSubmit={handleSave} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <Field label="Declared Sequence">
                      <Select value={readingType} onChange={(e) => setReadingType(e.target.value as ReadingType)}>
                        <option value="gross_first">Gross First (1st=Gross, 2nd=Tare)</option>
                        <option value="tare_first">Tare First (1st=Tare, 2nd=Gross)</option>
                      </Select>
                    </Field>
                    <Field label="Display Unit">
                      <Select value={unit} onChange={(e) => setUnit(e.target.value as WeightUnit)}>
                        <option value="MT">MT (Metric Tonnes)</option>
                        <option value="kg">kg (Kilograms)</option>
                        <option value="qtl">qtl (Quintals)</option>
                      </Select>
                    </Field>
                    <Field label="Reference Tare / Max Cap">
                      <div className="px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)] text-xs font-mono">
                        {vehicle ? `${vehicle.defaultTareKg.toLocaleString('en-IN')} / ${vehicle.maxGrossKg.toLocaleString('en-IN')} kg` : '—'}
                      </div>
                    </Field>
                  </div>

                  {/* Large Dual Readout Panel */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] flex flex-col justify-between">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                        1st Reading ({readingType === 'gross_first' ? 'GROSS' : 'TARE'})
                      </div>
                      <div className="text-3xl font-black weight-readout text-[var(--text-primary)] mt-2">
                        {selectedTicket.firstReadingKg.toLocaleString('en-IN')} <span className="text-sm font-semibold text-[var(--text-muted)]">kg</span>
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] mt-1">
                        {formatWeight(selectedTicket.firstReadingKg, unit)}
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-[#0f2342] text-white space-y-2">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-orange-400">
                        2nd Reading ({readingType === 'gross_first' ? 'TARE' : 'GROSS'}) in kg *
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={10}
                        value={secondInputKg}
                        onChange={(e) => setSecondInputKg(e.target.value)}
                        placeholder={readingType === 'gross_first' ? 'e.g. 11200' : 'e.g. 32500'}
                        required
                        className="w-full rounded-lg bg-white/10 border border-white/20 px-3.5 py-2 text-3xl font-black weight-readout text-white placeholder:text-slate-400 focus:border-[#f97316] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Live Arithmetic Preview */}
                  {preview && (
                    <div
                      className={`p-4 rounded-xl border ${
                        !preview.valid
                          ? 'border-red-300 bg-red-50 dark:bg-red-950/40 dark:border-red-900'
                          : preview.discrepancyFlag
                          ? 'border-amber-300 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-900'
                          : 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 dark:border-emerald-900'
                      }`}
                    >
                      {!preview.valid ? (
                        <div className="flex items-start gap-2 text-xs text-red-800 dark:text-red-300">
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span><strong>Validation Error:</strong> {preview.error}</span>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="grid grid-cols-3 gap-3 text-center">
                            <div>
                              <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">Gross</div>
                              <div className="text-lg font-extrabold weight-readout">{formatWeight(preview.grossKg, unit)}</div>
                            </div>
                            <div>
                              <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">Tare</div>
                              <div className="text-lg font-extrabold weight-readout">{formatWeight(preview.tareKg, unit)}</div>
                            </div>
                            <div className="rounded-lg bg-white/80 dark:bg-slate-900/70 py-1 px-2 border border-[#f97316]">
                              <div className="text-[10px] font-bold uppercase text-[#ea580c]">Net Weight</div>
                              <div className="text-lg font-black weight-readout text-[#0f2342] dark:text-white">{formatWeight(preview.netKg, unit)}</div>
                            </div>
                          </div>
                          <p className="text-xs text-[var(--text-secondary)]">
                            <strong>Calculation breakdown:</strong> {preview.explanation}
                          </p>
                          {preview.discrepancyFlag && (
                            <p className="text-xs font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              {preview.discrepancyReason} Saving will place this ticket on Discrepancy Hold.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {error && (
                    <div className="p-3 rounded-lg bg-red-50 text-red-700 text-xs">{error}</div>
                  )}

                  <Field label="Operator Note (optional)">
                    <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Manual observation or docket reference..." />
                  </Field>

                  <div className="flex justify-end gap-2">
                    <Button type="submit" disabled={Boolean(preview && !preview.valid)}>
                      <Scale className="w-4 h-4" /> Save 2nd Reading & Calculate Net
                    </Button>
                  </div>
                </form>
              </Card>

              <Card className="p-5">
                <h3 className="text-sm font-bold mb-3">Ticket History Timeline</h3>
                <TicketTimelineList ticket={selectedTicket} />
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
