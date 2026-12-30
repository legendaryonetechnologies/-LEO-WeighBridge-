import React, { useMemo, useState } from 'react';
import { Plus, Search, Upload, Download, Archive, RotateCcw, Eye, Edit2 } from 'lucide-react';
import { useWeighBridgeStore } from '../store/useWeighBridgeStore';
import { hasPermission } from '../lib/permissions';
import { exportToCsv, exportToExcel } from '../lib/exporters';
import { formatDateShort, formatINR } from '../lib/utils';
import type { VehicleRecord, VehicleType, Customer } from '../types/domain';
import { Button, Card, Drawer, EmptyState, Field, Input, Modal, Select, StatusBadge } from '../components/ui';
import { CsvImportModal } from '../components/shared/CsvImportModal';

export function RegistryPage() {
  const { db, addVehicle, updateVehicle, toggleVehicleActive, addCustomer, addMaterial, addToast } = useWeighBridgeStore();
  const [tab, setTab] = useState<'vehicles' | 'customers' | 'materials'>('vehicles');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');

  const [vehicleModal, setVehicleModal] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<VehicleRecord | null>(null);
  const [selectedVehicle, setSelectedVehicle] = useState<VehicleRecord | null>(null);

  const [customerModal, setCustomerModal] = useState(false);
  const [materialModal, setMaterialModal] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const canCreate = hasPermission(db.settings.activeRole, 'registry', 'create');
  const canEdit = hasPermission(db.settings.activeRole, 'registry', 'edit');
  const canArchive = hasPermission(db.settings.activeRole, 'registry', 'archive');
  const canExport = hasPermission(db.settings.activeRole, 'registry', 'export');

  const branchId = db.settings.activeBranchId;
  const defaultBranch = branchId === 'ALL' ? db.branches[0]?.id ?? 'br-cbe' : branchId;

  // Vehicle form state
  const [vForm, setVForm] = useState({
    reference: '',
    vehiclePlaceholder: '',
    typeLabel: 'Tipper' as VehicleType,
    customerId: db.customers[0]?.id ?? '',
    materialLabel: db.materials[0]?.label ?? '',
    driverAlias: '',
    defaultTareKg: '11000',
    maxGrossKg: '35000',
    branchId: defaultBranch,
    active: true,
    notes: '',
  });
  const [vError, setVError] = useState<string | null>(null);

  // Customer form state
  const [cForm, setCForm] = useState({
    aliasCode: '',
    name: '',
    category: 'Quarry' as Customer['category'],
    contactAlias: '',
    phonePlaceholder: '+91-00000-00000',
    gstinDemoPlaceholder: '33DEMO0000A1Z0',
    creditLimitInr: '50000',
    defaultRatePerWeighment: String(db.settings.defaultWeighmentRateInr),
    branchId: defaultBranch,
    active: true,
  });
  const [cError, setCError] = useState<string | null>(null);

  // Material form state
  const [mForm, setMForm] = useState({
    code: '',
    label: '',
    category: 'Aggregates' as const,
    defaultUnit: 'MT' as const,
    defaultRatePerMt: '20',
  });

  const filteredVehicles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.vehicles.filter((v) => {
      if (branchId !== 'ALL' && v.branchId !== branchId) return false;
      if (statusFilter === 'active' && !v.active) return false;
      if (statusFilter === 'inactive' && v.active) return false;
      if (typeFilter !== 'ALL' && v.typeLabel !== typeFilter) return false;
      if (!q) return true;
      return `${v.reference} ${v.vehiclePlaceholder} ${v.typeLabel} ${v.customerAlias} ${v.materialLabel} ${v.driverAlias}`.toLowerCase().includes(q);
    });
  }, [db.vehicles, branchId, statusFilter, typeFilter, search]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.customers.filter((c) => {
      if (branchId !== 'ALL' && c.branchId !== branchId) return false;
      if (statusFilter === 'active' && !c.active) return false;
      if (statusFilter === 'inactive' && c.active) return false;
      if (!q) return true;
      return `${c.aliasCode} ${c.name} ${c.category} ${c.contactAlias}`.toLowerCase().includes(q);
    });
  }, [db.customers, branchId, statusFilter, search]);

  const openNewVehicle = () => {
    setEditingVehicle(null);
    setVError(null);
    setVForm({
      reference: `VEH-REF-${String(db.vehicles.length + 101)}`,
      vehiclePlaceholder: '',
      typeLabel: 'Tipper',
      customerId: db.customers[0]?.id ?? '',
      materialLabel: db.materials[0]?.label ?? '',
      driverAlias: '',
      defaultTareKg: '11000',
      maxGrossKg: '35000',
      branchId: defaultBranch,
      active: true,
      notes: '',
    });
    setVehicleModal(true);
  };

  const openEditVehicle = (v: VehicleRecord) => {
    setEditingVehicle(v);
    setVError(null);
    setVForm({
      reference: v.reference,
      vehiclePlaceholder: v.vehiclePlaceholder,
      typeLabel: v.typeLabel,
      customerId: v.customerId,
      materialLabel: v.materialLabel,
      driverAlias: v.driverAlias,
      defaultTareKg: String(v.defaultTareKg),
      maxGrossKg: String(v.maxGrossKg),
      branchId: v.branchId,
      active: v.active,
      notes: v.notes ?? '',
    });
    setVehicleModal(true);
  };

  const handleSaveVehicle = (e: React.FormEvent) => {
    e.preventDefault();
    setVError(null);
    const payload = {
      reference: vForm.reference.trim() || `VEH-REF-${Date.now().toString().slice(-4)}`,
      vehiclePlaceholder: vForm.vehiclePlaceholder.trim(),
      typeLabel: vForm.typeLabel,
      customerId: vForm.customerId,
      materialLabel: vForm.materialLabel.trim(),
      driverAlias: vForm.driverAlias.trim() || 'Driver-Unassigned',
      defaultTareKg: Number(vForm.defaultTareKg) || 0,
      maxGrossKg: Number(vForm.maxGrossKg) || 0,
      branchId: vForm.branchId,
      active: vForm.active,
      notes: vForm.notes,
    };

    if (editingVehicle) {
      updateVehicle(editingVehicle.id, payload);
      addToast({ type: 'success', title: 'Vehicle updated', description: payload.vehiclePlaceholder });
      setVehicleModal(false);
    } else {
      const res = addVehicle(payload);
      if (!res.ok) {
        setVError(res.error ?? 'Failed to add vehicle.');
        return;
      }
      addToast({ type: 'success', title: 'Vehicle registered', description: payload.vehiclePlaceholder });
      setVehicleModal(false);
    }
  };

  const handleSaveCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    setCError(null);
    const res = addCustomer({
      ...cForm,
      creditLimitInr: Number(cForm.creditLimitInr) || 0,
      defaultRatePerWeighment: Number(cForm.defaultRatePerWeighment) || db.settings.defaultWeighmentRateInr,
    });
    if (!res.ok) {
      setCError(res.error ?? 'Failed to add customer.');
      return;
    }
    addToast({ type: 'success', title: 'Customer alias added', description: cForm.name });
    setCustomerModal(false);
  };

  const handleSaveMaterial = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mForm.code.trim() || !mForm.label.trim()) return;
    addMaterial({
      code: mForm.code.trim().toUpperCase(),
      label: mForm.label.trim(),
      category: mForm.category,
      defaultUnit: mForm.defaultUnit,
      defaultRatePerMt: Number(mForm.defaultRatePerMt) || 0,
      active: true,
    });
    addToast({ type: 'success', title: 'Material added', description: mForm.label });
    setMaterialModal(false);
  };

  const handleExport = (format: 'csv' | 'xlsx') => {
    const rows = filteredVehicles.map((v) => ({
      Reference: v.reference,
      VehiclePlaceholder: v.vehiclePlaceholder,
      Type: v.typeLabel,
      CustomerAlias: v.customerAlias,
      Material: v.materialLabel,
      DriverAlias: v.driverAlias,
      DefaultTareKg: v.defaultTareKg,
      MaxGrossKg: v.maxGrossKg,
      Status: v.active ? 'Active' : 'Archived',
    }));
    if (format === 'csv') exportToCsv(rows, 'leo-weighbridge-vehicles.csv');
    else exportToExcel(rows, 'leo-weighbridge-vehicles.xlsx', 'Vehicles');
    addToast({ type: 'success', title: `Exported ${rows.length} vehicle(s)`, description: `Format: ${format.toUpperCase()}` });
  };

  const handleImportVehicles = (rows: Record<string, string>[]) => {
    let imported = 0;
    let skipped = 0;
    const errors: string[] = [];
    rows.forEach((r, idx) => {
      const cust = db.customers.find(
        (c) => c.aliasCode.toLowerCase() === (r.customerAlias ?? '').toLowerCase() || c.name.toLowerCase().includes((r.customerAlias ?? '').toLowerCase())
      ) ?? db.customers[0];
      const res = addVehicle({
        reference: r.reference || `VEH-IMP-${idx + 1}`,
        vehiclePlaceholder: r.vehiclePlaceholder,
        typeLabel: (['Tipper', 'Trailer', 'Flatbed', 'Tanker', 'Container', 'LCV'].includes(r.typeLabel) ? r.typeLabel : 'Tipper') as VehicleType,
        customerId: cust.id,
        materialLabel: r.materialLabel || 'General Cargo',
        driverAlias: r.driverAlias || 'Driver-Imported',
        defaultTareKg: Number(r.defaultTareKg) || 10000,
        maxGrossKg: Number(r.maxGrossKg) || 35000,
        branchId: defaultBranch,
        active: true,
      });
      if (res.ok) imported++;
      else {
        skipped++;
        errors.push(`Row ${idx + 1}: ${res.error}`);
      }
    });
    return { imported, skipped, errors };
  };

  const linkedTickets = selectedVehicle
    ? db.tickets.filter((t) => t.vehicleId === selectedVehicle.id)
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)]">01. Vehicle & Customer Registry</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Synthetic vehicle placeholders, customer aliases and material catalog — no real registration numbers.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canExport && tab === 'vehicles' && (
            <>
              <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
                <Upload className="w-3.5 h-3.5" /> Import CSV/XLSX
              </Button>
              <Button size="sm" variant="outline" onClick={() => handleExport('csv')}>
                <Download className="w-3.5 h-3.5" /> CSV
              </Button>
              <Button size="sm" variant="outline" onClick={() => handleExport('xlsx')}>
                <Download className="w-3.5 h-3.5" /> Excel
              </Button>
            </>
          )}
          {canCreate && tab === 'vehicles' && (
            <Button size="sm" onClick={openNewVehicle}>
              <Plus className="w-3.5 h-3.5" /> Register Vehicle
            </Button>
          )}
          {canCreate && tab === 'customers' && (
            <Button size="sm" onClick={() => { setCError(null); setCustomerModal(true); }}>
              <Plus className="w-3.5 h-3.5" /> Add Customer
            </Button>
          )}
          {canCreate && tab === 'materials' && (
            <Button size="sm" onClick={() => setMaterialModal(true)}>
              <Plus className="w-3.5 h-3.5" /> Add Material
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-1">
          {[
            { id: 'vehicles', label: `Vehicles (${filteredVehicles.length})` },
            { id: 'customers', label: `Customers (${filteredCustomers.length})` },
            { id: 'materials', label: `Materials (${db.materials.length})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                tab === t.id ? 'bg-[#0f2342] text-white' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-[var(--text-muted)]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search registry..."
              className="pl-8 w-52 py-1.5 text-xs"
            />
          </div>
          {tab === 'vehicles' && (
            <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="w-32 py-1.5 text-xs">
              <option value="ALL">All Types</option>
              {['Tipper', 'Trailer', 'Flatbed', 'Tanker', 'Container', 'LCV'].map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </Select>
          )}
          {tab !== 'materials' && (
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} className="w-28 py-1.5 text-xs">
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="inactive">Archived</option>
            </Select>
          )}
        </div>
      </div>

      {/* Vehicles Table */}
      {tab === 'vehicles' && (
        <Card className="overflow-hidden">
          {filteredVehicles.length === 0 ? (
            <EmptyState
              title="No vehicles match your filters"
              description="Register a fictional vehicle placeholder or clear your search/status filters."
              action={canCreate ? <Button size="sm" onClick={openNewVehicle}>Register Vehicle</Button> : undefined}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[var(--bg-subtle)] text-[var(--text-muted)] uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="text-left px-4 py-3 font-bold">Reference</th>
                    <th className="text-left px-4 py-3 font-bold">Vehicle Placeholder</th>
                    <th className="text-left px-4 py-3 font-bold">Type</th>
                    <th className="text-left px-4 py-3 font-bold">Customer Alias</th>
                    <th className="text-left px-4 py-3 font-bold">Material</th>
                    <th className="text-left px-4 py-3 font-bold">Driver Alias</th>
                    <th className="text-right px-4 py-3 font-bold">Ref. Tare / Max</th>
                    <th className="text-left px-4 py-3 font-bold">Status</th>
                    <th className="text-right px-4 py-3 font-bold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-color)]">
                  {filteredVehicles.map((v) => (
                    <tr key={v.id} className="hover:bg-[var(--bg-subtle)]/40 transition-colors">
                      <td className="px-4 py-3 font-mono text-[var(--text-muted)]">{v.reference}</td>
                      <td className="px-4 py-3 font-bold font-mono text-[var(--text-primary)]">{v.vehiclePlaceholder}</td>
                      <td className="px-4 py-3">{v.typeLabel}</td>
                      <td className="px-4 py-3">{v.customerAlias}</td>
                      <td className="px-4 py-3">{v.materialLabel}</td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">{v.driverAlias}</td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {v.defaultTareKg.toLocaleString('en-IN')} / {v.maxGrossKg.toLocaleString('en-IN')} kg
                      </td>
                      <td className="px-4 py-3"><StatusBadge status={v.active ? 'active' : 'inactive'} /></td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <Button size="sm" variant="ghost" onClick={() => setSelectedVehicle(v)} title="View details">
                            <Eye className="w-3.5 h-3.5" />
                          </Button>
                          {canEdit && (
                            <Button size="sm" variant="ghost" onClick={() => openEditVehicle(v)} title="Edit vehicle">
                              <Edit2 className="w-3.5 h-3.5" />
                            </Button>
                          )}
                          {canArchive && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                toggleVehicleActive(v.id);
                                addToast({ type: 'info', title: v.active ? 'Vehicle archived' : 'Vehicle restored', description: v.vehiclePlaceholder });
                              }}
                              title={v.active ? 'Archive' : 'Restore'}
                            >
                              {v.active ? <Archive className="w-3.5 h-3.5" /> : <RotateCcw className="w-3.5 h-3.5" />}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Customers Table */}
      {tab === 'customers' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[var(--bg-subtle)] text-[var(--text-muted)] uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="text-left px-4 py-3 font-bold">Alias Code</th>
                  <th className="text-left px-4 py-3 font-bold">Customer Name (Demo)</th>
                  <th className="text-left px-4 py-3 font-bold">Category</th>
                  <th className="text-left px-4 py-3 font-bold">Contact Alias</th>
                  <th className="text-right px-4 py-3 font-bold">Default Rate</th>
                  <th className="text-right px-4 py-3 font-bold">Credit Limit</th>
                  <th className="text-left px-4 py-3 font-bold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {filteredCustomers.map((c) => (
                  <tr key={c.id} className="hover:bg-[var(--bg-subtle)]/40">
                    <td className="px-4 py-3 font-mono font-semibold">{c.aliasCode}</td>
                    <td className="px-4 py-3 font-semibold text-[var(--text-primary)]">{c.name}</td>
                    <td className="px-4 py-3">{c.category}</td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">{c.contactAlias}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatINR(c.defaultRatePerWeighment)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatINR(c.creditLimitInr)}</td>
                    <td className="px-4 py-3"><StatusBadge status={c.active ? 'active' : 'inactive'} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Materials Table */}
      {tab === 'materials' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {db.materials.map((m) => (
            <Card key={m.id} className="p-4 space-y-2">
              <div className="flex items-start justify-between">
                <span className="font-mono text-[11px] font-bold text-[#f97316]">{m.code}</span>
                <StatusBadge status={m.active ? 'active' : 'inactive'} />
              </div>
              <div className="text-sm font-bold text-[var(--text-primary)]">{m.label}</div>
              <div className="text-xs text-[var(--text-muted)] flex justify-between pt-2 border-t border-[var(--border-color)]">
                <span>{m.category}</span>
                <span>Unit: <strong>{m.defaultUnit}</strong></span>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Vehicle Detail Drawer */}
      <Drawer
        open={Boolean(selectedVehicle)}
        onClose={() => setSelectedVehicle(null)}
        title={selectedVehicle?.vehiclePlaceholder ?? ''}
        subtitle={selectedVehicle ? `${selectedVehicle.reference} • ${selectedVehicle.customerAlias}` : ''}
      >
        {selectedVehicle && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-2 gap-3 p-3.5 rounded-lg bg-[var(--bg-subtle)]">
              <div><span className="text-[var(--text-muted)] block">Vehicle Type</span><strong>{selectedVehicle.typeLabel}</strong></div>
              <div><span className="text-[var(--text-muted)] block">Driver Alias</span><strong>{selectedVehicle.driverAlias}</strong></div>
              <div><span className="text-[var(--text-muted)] block">Default Material</span><strong>{selectedVehicle.materialLabel}</strong></div>
              <div><span className="text-[var(--text-muted)] block">Status</span><StatusBadge status={selectedVehicle.active ? 'active' : 'inactive'} /></div>
              <div><span className="text-[var(--text-muted)] block">Reference Tare</span><strong className="weight-readout">{selectedVehicle.defaultTareKg.toLocaleString('en-IN')} kg</strong></div>
              <div><span className="text-[var(--text-muted)] block">Max Gross Cap.</span><strong className="weight-readout">{selectedVehicle.maxGrossKg.toLocaleString('en-IN')} kg</strong></div>
            </div>
            <div>
              <h3 className="font-bold text-sm mb-2">Linked Weighment Transactions ({linkedTickets.length})</h3>
              {linkedTickets.length === 0 ? (
                <p className="text-[var(--text-muted)]">No weighment tickets linked to this vehicle yet.</p>
              ) : (
                <div className="space-y-2">
                  {linkedTickets.map((t) => (
                    <div key={t.id} className="p-3 rounded-lg border border-[var(--border-color)] flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold font-mono">{t.ticketId}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">{formatDateShort(t.createdAt)} • {t.materialLabel}</div>
                      </div>
                      <div className="text-right space-y-1">
                        <StatusBadge status={t.status} />
                        {typeof t.netKg === 'number' && (
                          <div className="font-mono font-bold">{t.netKg.toLocaleString('en-IN')} kg net</div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>

      {/* Register/Edit Vehicle Modal */}
      <Modal
        open={vehicleModal}
        onClose={() => setVehicleModal(false)}
        title={editingVehicle ? 'Edit Vehicle Placeholder' : 'Register Synthetic Vehicle'}
        subtitle="Use fictional placeholders only — never real license plates or personal details."
      >
        <form onSubmit={handleSaveVehicle} className="space-y-4">
          {vError && <div className="p-3 rounded-lg bg-red-50 text-red-700 text-xs">{vError}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Reference Code" required>
              <Input value={vForm.reference} onChange={(e) => setVForm({ ...vForm, reference: e.target.value })} required />
            </Field>
            <Field label="Vehicle Placeholder" required hint="Example: SIM-TIP-901">
              <Input value={vForm.vehiclePlaceholder} onChange={(e) => setVForm({ ...vForm, vehiclePlaceholder: e.target.value })} placeholder="SIM-TIP-901" required />
            </Field>
            <Field label="Vehicle Type Label" required>
              <Select value={vForm.typeLabel} onChange={(e) => setVForm({ ...vForm, typeLabel: e.target.value as VehicleType })}>
                {['Tipper', 'Trailer', 'Flatbed', 'Tanker', 'Container', 'LCV'].map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </Select>
            </Field>
            <Field label="Customer Alias" required>
              <Select value={vForm.customerId} onChange={(e) => setVForm({ ...vForm, customerId: e.target.value })}>
                {db.customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Material Label" required>
              <Input list="mat-options" value={vForm.materialLabel} onChange={(e) => setVForm({ ...vForm, materialLabel: e.target.value })} required />
              <datalist id="mat-options">
                {db.materials.map((m) => <option key={m.id} value={m.label} />)}
              </datalist>
            </Field>
            <Field label="Driver Alias" required>
              <Input value={vForm.driverAlias} onChange={(e) => setVForm({ ...vForm, driverAlias: e.target.value })} placeholder="Driver-Demo" required />
            </Field>
            <Field label="Default Tare (kg)" required>
              <Input type="number" min={0} value={vForm.defaultTareKg} onChange={(e) => setVForm({ ...vForm, defaultTareKg: e.target.value })} required />
            </Field>
            <Field label="Max Gross Capacity (kg)" required>
              <Input type="number" min={0} value={vForm.maxGrossKg} onChange={(e) => setVForm({ ...vForm, maxGrossKg: e.target.value })} required />
            </Field>
            <Field label="Branch">
              <Select value={vForm.branchId} onChange={(e) => setVForm({ ...vForm, branchId: e.target.value })}>
                {db.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            </Field>
            <Field label="Active Status">
              <Select value={vForm.active ? 'true' : 'false'} onChange={(e) => setVForm({ ...vForm, active: e.target.value === 'true' })}>
                <option value="true">Active</option>
                <option value="false">Archived</option>
              </Select>
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setVehicleModal(false)}>Cancel</Button>
            <Button type="submit">{editingVehicle ? 'Save Changes' : 'Register Vehicle'}</Button>
          </div>
        </form>
      </Modal>

      {/* Add Customer Modal */}
      <Modal open={customerModal} onClose={() => setCustomerModal(false)} title="Add Customer Alias (Demo)">
        <form onSubmit={handleSaveCustomer} className="space-y-4">
          {cError && <div className="p-3 rounded-lg bg-red-50 text-red-700 text-xs">{cError}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Alias Code" required><Input value={cForm.aliasCode} onChange={(e) => setCForm({ ...cForm, aliasCode: e.target.value })} placeholder="CUST-XYZ" required /></Field>
            <Field label="Customer Name (Demo)" required><Input value={cForm.name} onChange={(e) => setCForm({ ...cForm, name: e.target.value })} placeholder="Southern Aggregates (Demo)" required /></Field>
            <Field label="Category"><Select value={cForm.category} onChange={(e) => setCForm({ ...cForm, category: e.target.value as Customer['category'] })}><option value="Quarry">Quarry</option><option value="Steel & Cement">Steel & Cement</option><option value="Agro & Grain">Agro & Grain</option><option value="Logistics">Logistics</option><option value="Manufacturing">Manufacturing</option></Select></Field>
            <Field label="Contact Alias"><Input value={cForm.contactAlias} onChange={(e) => setCForm({ ...cForm, contactAlias: e.target.value })} placeholder="Dispatch Clerk" /></Field>
            <Field label="Default Rate (INR)"><Input type="number" min={0} value={cForm.defaultRatePerWeighment} onChange={(e) => setCForm({ ...cForm, defaultRatePerWeighment: e.target.value })} /></Field>
            <Field label="Credit Limit (INR)"><Input type="number" min={0} value={cForm.creditLimitInr} onChange={(e) => setCForm({ ...cForm, creditLimitInr: e.target.value })} /></Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCustomerModal(false)}>Cancel</Button>
            <Button type="submit">Add Customer</Button>
          </div>
        </form>
      </Modal>

      {/* Add Material Modal */}
      <Modal open={materialModal} onClose={() => setMaterialModal(false)} title="Add Material Type">
        <form onSubmit={handleSaveMaterial} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Code" required><Input value={mForm.code} onChange={(e) => setMForm({ ...mForm, code: e.target.value })} placeholder="MAT-GRVL" required /></Field>
            <Field label="Label" required><Input value={mForm.label} onChange={(e) => setMForm({ ...mForm, label: e.target.value })} placeholder="40mm Gravel" required /></Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setMaterialModal(false)}>Cancel</Button>
            <Button type="submit">Add Material</Button>
          </div>
        </form>
      </Modal>

      <CsvImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Vehicles (CSV / Excel)"
        requiredFields={[
          { key: 'vehiclePlaceholder', label: 'Vehicle Placeholder' },
          { key: 'typeLabel', label: 'Type Label' },
          { key: 'customerAlias', label: 'Customer Alias' },
          { key: 'materialLabel', label: 'Material Label' },
          { key: 'driverAlias', label: 'Driver Alias' },
        ]}
        onImportRows={handleImportVehicles}
      />
    </div>
  );
}
