import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Search, LayoutGrid, List, Scale, XCircle, Eye } from 'lucide-react';
import { useWeighBridgeStore } from '../store/useWeighBridgeStore';
import { hasPermission } from '../lib/permissions';
import { formatDateTime } from '../lib/utils';
import { formatWeight } from '../lib/calculations';
import type { ReadingType, WeighmentTicket, WeightUnit } from '../types/domain';
import { Button, Card, Drawer, EmptyState, Field, Input, Modal, Select, StatusBadge } from '../components/ui';
import { TicketPipelineBar, TicketTimelineList } from '../components/shared/TicketTimeline';

export function QueuePage() {
  const { db, createTicket, cancelTicket, addToast } = useWeighBridgeStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [viewMode, setViewMode] = useState<'queue' | 'table'>('queue');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>(searchParams.get('status') ?? 'ALL');
  const [createOpen, setCreateOpen] = useState(searchParams.get('new') === '1');
  const [selectedTicket, setSelectedTicket] = useState<WeighmentTicket | null>(null);

  const canCreate = hasPermission(db.settings.activeRole, 'queue', 'create');
  const branchId = db.settings.activeBranchId;
  const defaultBranch = branchId === 'ALL' ? db.branches[0]?.id ?? 'br-cbe' : branchId;

  const [form, setForm] = useState({
    branchId: defaultBranch,
    customTicketId: '',
    vehicleId: db.vehicles.find((v) => v.active)?.id ?? '',
    customerId: db.customers.find((c) => c.active)?.id ?? '',
    materialLabel: '',
    driverAlias: '',
    readingType: 'gross_first' as ReadingType,
    firstReadingKg: '',
    unit: db.settings.defaultUnit as WeightUnit,
    sourceLabel: 'Origin Yard (Demo)',
    destinationLabel: 'Destination Site (Demo)',
  });
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setCreateOpen(true);
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const handleVehicleChange = (vehicleId: string) => {
    const v = db.vehicles.find((item) => item.id === vehicleId);
    setForm((prev) => ({
      ...prev,
      vehicleId,
      customerId: v?.customerId ?? prev.customerId,
      materialLabel: v?.materialLabel ?? prev.materialLabel,
      driverAlias: v?.driverAlias ?? prev.driverAlias,
      branchId: v?.branchId ?? prev.branchId,
    }));
  };

  const filteredTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.tickets.filter((t) => {
      if (t.archived) return false;
      if (branchId !== 'ALL' && t.branchId !== branchId) return false;
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (!q) return true;
      return `${t.ticketId} ${t.vehiclePlaceholder} ${t.customerAlias} ${t.materialLabel} ${t.driverAlias}`.toLowerCase().includes(q);
    });
  }, [db.tickets, branchId, statusFilter, search]);

  const handleCreateTicket = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const val = Number(form.firstReadingKg);
    if (!Number.isFinite(val) || val <= 0) {
      setFormError('Enter a valid positive first reading value in kg.');
      return;
    }
    const res = createTicket({
      branchId: form.branchId,
      vehicleId: form.vehicleId,
      customerId: form.customerId,
      materialLabel: form.materialLabel,
      driverAlias: form.driverAlias,
      readingType: form.readingType,
      firstReadingKg: val,
      unit: form.unit,
      sourceLabel: form.sourceLabel,
      destinationLabel: form.destinationLabel,
      customTicketId: form.customTicketId || undefined,
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Failed to create ticket.');
      return;
    }
    addToast({
      type: 'success',
      title: `Ticket ${res.ticket?.ticketId} queued`,
      description: `First reading (${val.toLocaleString('en-IN')} kg) logged locally.`,
    });
    setCreateOpen(false);
    setForm((prev) => ({ ...prev, firstReadingKg: '', customTicketId: '' }));
  };

  const queueColumns = [
    { key: 'pending_second_reading', title: 'Pending 2nd Reading', accent: 'border-t-amber-500' },
    { key: 'discrepancy_hold', title: 'Discrepancy Hold', accent: 'border-t-red-500' },
    { key: 'net_calculated', title: 'Net Calculated', accent: 'border-t-blue-500' },
    { key: 'billed', title: 'Reviewed & Billed', accent: 'border-t-emerald-500' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)]">02. Weighment Queue</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Manual first reading log — no connection to live weighbridge scale or automatic telemetry.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-0.5">
            <button
              onClick={() => setViewMode('queue')}
              className={`px-2.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1 cursor-pointer ${viewMode === 'queue' ? 'bg-[#0f2342] text-white' : 'text-[var(--text-secondary)]'}`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Board
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`px-2.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1 cursor-pointer ${viewMode === 'table' ? 'bg-[#0f2342] text-white' : 'text-[var(--text-secondary)]'}`}
            >
              <List className="w-3.5 h-3.5" /> Table
            </button>
          </div>
          {canCreate && (
            <Button size="sm" onClick={() => { setFormError(null); setCreateOpen(true); }}>
              <Plus className="w-3.5 h-3.5" /> New 1st Reading
            </Button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-[var(--text-muted)]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ticket, vehicle, customer..."
            className="pl-8 w-64 py-1.5 text-xs"
          />
        </div>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-44 py-1.5 text-xs">
          <option value="ALL">All Statuses</option>
          <option value="pending_second_reading">Pending 2nd Reading</option>
          <option value="discrepancy_hold">Discrepancy Hold</option>
          <option value="net_calculated">Net Calculated</option>
          <option value="slip_reviewed">Slip Reviewed</option>
          <option value="billed">Billed</option>
          <option value="cancelled">Cancelled</option>
          <option value="reversed">Reversed</option>
        </Select>
      </div>

      {/* Queue Board View */}
      {viewMode === 'queue' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {queueColumns.map((col) => {
            const colTickets = filteredTickets.filter((t) =>
              col.key === 'billed'
                ? t.status === 'billed' || t.status === 'slip_reviewed'
                : t.status === col.key
            );
            return (
              <div key={col.key} className={`wb-card border-t-4 ${col.accent} flex flex-col max-h-[68vh]`}>
                <div className="px-3.5 py-2.5 border-b border-[var(--border-color)] flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--text-primary)]">{col.title}</span>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                    {colTickets.length}
                  </span>
                </div>
                <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
                  {colTickets.length === 0 ? (
                    <div className="text-[11px] text-[var(--text-muted)] text-center py-6">No tickets</div>
                  ) : (
                    colTickets.map((t) => (
                      <div key={t.id} className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-3 space-y-2 hover:border-[#f97316] transition-colors">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-mono font-bold text-xs text-[var(--text-primary)]">{t.ticketId}</span>
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] uppercase">
                            {t.readingType === 'gross_first' ? 'Gross 1st' : 'Tare 1st'}
                          </span>
                        </div>
                        <div>
                          <div className="text-xs font-semibold">{t.vehiclePlaceholder} • {t.driverAlias}</div>
                          <div className="text-[11px] text-[var(--text-muted)] truncate">{t.customerAlias}</div>
                          <div className="text-[11px] text-[var(--text-secondary)] truncate">{t.materialLabel}</div>
                        </div>
                        <div className="p-2 rounded bg-[var(--bg-subtle)] flex items-center justify-between text-[11px]">
                          <span className="text-[var(--text-muted)]">1st Reading</span>
                          <span className="font-bold weight-readout text-[var(--text-primary)]">
                            {t.firstReadingKg.toLocaleString('en-IN')} kg
                          </span>
                        </div>
                        {typeof t.netKg === 'number' && (
                          <div className="text-[11px] flex items-center justify-between">
                            <span className="text-[var(--text-muted)]">Net Weight</span>
                            <span className="font-bold weight-readout text-[#ea580c] dark:text-orange-400">
                              {formatWeight(t.netKg, t.unit)}
                            </span>
                          </div>
                        )}
                        <div className="flex items-center justify-between pt-1 border-t border-[var(--border-color)]">
                          <button
                            onClick={() => setSelectedTicket(t)}
                            className="text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer flex items-center gap-1"
                          >
                            <Eye className="w-3 h-3" /> Timeline
                          </button>
                          {(t.status === 'pending_second_reading' || t.status === 'discrepancy_hold') ? (
                            <Link
                              to={`/second-reading?ticket=${t.id}`}
                              className="text-[11px] font-bold text-[#f97316] hover:underline flex items-center gap-1"
                            >
                              <Scale className="w-3 h-3" /> {t.status === 'discrepancy_hold' ? 'Review' : '2nd Reading'}
                            </Link>
                          ) : t.status === 'net_calculated' ? (
                            <Link to="/slips" className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline">
                              Issue Slip →
                            </Link>
                          ) : (
                            <Link to="/slips" className="text-[11px] text-[var(--text-muted)] hover:underline">
                              View Slip
                            </Link>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          {filteredTickets.length === 0 ? (
            <EmptyState title="No weighment tickets found" description="Create a first reading ticket to populate the queue." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[var(--bg-subtle)] text-[var(--text-muted)] uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="text-left px-4 py-3 font-bold">Ticket ID</th>
                    <th className="text-left px-4 py-3 font-bold">Customer</th>
                    <th className="text-left px-4 py-3 font-bold">Vehicle</th>
                    <th className="text-left px-4 py-3 font-bold">Material</th>
                    <th className="text-right px-4 py-3 font-bold">1st Reading</th>
                    <th className="text-left px-4 py-3 font-bold">1st Time</th>
                    <th className="text-left px-4 py-3 font-bold">Status</th>
                    <th className="text-right px-4 py-3 font-bold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-color)]">
                  {filteredTickets.map((t) => (
                    <tr key={t.id} className="hover:bg-[var(--bg-subtle)]/40">
                      <td className="px-4 py-3 font-mono font-bold">{t.ticketId}</td>
                      <td className="px-4 py-3">{t.customerAlias}</td>
                      <td className="px-4 py-3 font-mono">{t.vehiclePlaceholder}</td>
                      <td className="px-4 py-3">{t.materialLabel}</td>
                      <td className="px-4 py-3 text-right font-mono font-semibold">{t.firstReadingKg.toLocaleString('en-IN')} kg</td>
                      <td className="px-4 py-3 tabular-nums text-[var(--text-muted)]">{formatDateTime(t.firstTime)}</td>
                      <td className="px-4 py-3"><StatusBadge status={t.status} /></td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                        <Button size="sm" variant="ghost" onClick={() => setSelectedTicket(t)}><Eye className="w-3.5 h-3.5" /></Button>
                        {t.status === 'pending_second_reading' && (
                          <Button size="sm" onClick={() => navigate(`/second-reading?ticket=${t.id}`)}>2nd Reading</Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Ticket Detail Drawer */}
      <Drawer
        open={Boolean(selectedTicket)}
        onClose={() => setSelectedTicket(null)}
        title={selectedTicket?.ticketId ?? ''}
        subtitle={selectedTicket ? `${selectedTicket.vehiclePlaceholder} • ${selectedTicket.customerAlias}` : ''}
      >
        {selectedTicket && (
          <div className="space-y-5 text-xs">
            <TicketPipelineBar ticket={selectedTicket} />
            <div className="grid grid-cols-2 gap-3 p-3.5 rounded-lg bg-[var(--bg-subtle)]">
              <div><span className="text-[var(--text-muted)] block">Sequence</span><strong>{selectedTicket.readingType === 'gross_first' ? 'Gross First' : 'Tare First'}</strong></div>
              <div><span className="text-[var(--text-muted)] block">1st Reading</span><strong className="weight-readout">{selectedTicket.firstReadingKg.toLocaleString('en-IN')} kg</strong></div>
              <div><span className="text-[var(--text-muted)] block">Material</span><strong>{selectedTicket.materialLabel}</strong></div>
              <div><span className="text-[var(--text-muted)] block">Driver Alias</span><strong>{selectedTicket.driverAlias}</strong></div>
              <div><span className="text-[var(--text-muted)] block">Source</span><strong>{selectedTicket.sourceLabel}</strong></div>
              <div><span className="text-[var(--text-muted)] block">Destination</span><strong>{selectedTicket.destinationLabel}</strong></div>
            </div>
            <div>
              <h3 className="font-bold text-sm mb-3">Weighment Ticket Timeline</h3>
              <TicketTimelineList ticket={selectedTicket} />
            </div>
            {selectedTicket.status === 'pending_second_reading' && (
              <div className="flex items-center justify-between pt-4 border-t border-[var(--border-color)]">
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    cancelTicket(selectedTicket.id, 'Cancelled from queue drawer.');
                    addToast({ type: 'warning', title: 'Ticket cancelled', description: selectedTicket.ticketId });
                    setSelectedTicket(null);
                  }}
                >
                  <XCircle className="w-3.5 h-3.5" /> Cancel Ticket
                </Button>
                <Button size="sm" onClick={() => navigate(`/second-reading?ticket=${selectedTicket.id}`)}>
                  Proceed to 2nd Reading →
                </Button>
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* Create First Reading Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Log Manual First Reading"
        subtitle="Enter synthetic weighbridge entry manually. No live scale hardware is connected."
      >
        <form onSubmit={handleCreateTicket} className="space-y-4">
          {formError && <div className="p-3 rounded-lg bg-red-50 text-red-700 text-xs">{formError}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Vehicle Placeholder" required>
              <Select value={form.vehicleId} onChange={(e) => handleVehicleChange(e.target.value)} required>
                <option value="">— Select vehicle —</option>
                {db.vehicles.filter((v) => v.active).map((v) => (
                  <option key={v.id} value={v.id}>{v.vehiclePlaceholder} ({v.typeLabel} • {v.customerAlias})</option>
                ))}
              </Select>
            </Field>
            <Field label="Customer Alias" required>
              <Select value={form.customerId} onChange={(e) => setForm({ ...form, customerId: e.target.value })} required>
                {db.customers.filter((c) => c.active).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Declared Sequence (Reading Type)" required>
              <Select value={form.readingType} onChange={(e) => setForm({ ...form, readingType: e.target.value as ReadingType })}>
                <option value="gross_first">Gross First (Loaded IN → Empty OUT)</option>
                <option value="tare_first">Tare First (Empty IN → Loaded OUT)</option>
              </Select>
            </Field>
            <Field label="Display Unit">
              <Select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value as WeightUnit })}>
                <option value="MT">MT (Metric Tonnes)</option>
                <option value="kg">kg (Kilograms)</option>
                <option value="qtl">qtl (Quintals)</option>
              </Select>
            </Field>
            <Field label="Material Label" required>
              <Input value={form.materialLabel} onChange={(e) => setForm({ ...form, materialLabel: e.target.value })} placeholder="20mm Blue Metal Aggregate" required />
            </Field>
            <Field label="Driver Alias">
              <Input value={form.driverAlias} onChange={(e) => setForm({ ...form, driverAlias: e.target.value })} placeholder="Driver-Demo" />
            </Field>
            <Field label="Source Label">
              <Input value={form.sourceLabel} onChange={(e) => setForm({ ...form, sourceLabel: e.target.value })} />
            </Field>
            <Field label="Destination Label">
              <Input value={form.destinationLabel} onChange={(e) => setForm({ ...form, destinationLabel: e.target.value })} />
            </Field>
          </div>

          {/* Large Numeric Entry Box */}
          <div className="p-4 rounded-xl bg-[#0f2342] text-white space-y-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-orange-400">
              First Reading Value (in kg) — Manual Demo Entry *
            </label>
            <input
              type="number"
              min={0}
              step={10}
              value={form.firstReadingKg}
              onChange={(e) => setForm({ ...form, firstReadingKg: e.target.value })}
              placeholder="e.g. 28500"
              required
              className="w-full rounded-lg bg-white/10 border border-white/20 px-4 py-3 text-3xl font-black weight-readout text-white placeholder:text-slate-400 focus:border-[#f97316] focus:outline-none"
            />
            <div className="text-[11px] text-slate-300">
              Preview: {form.firstReadingKg ? `${(Number(form.firstReadingKg) / 1000).toFixed(3)} MT` : '0.000 MT'}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit">Log First Reading & Queue</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
