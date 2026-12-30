import React, { useState } from 'react';
import { Save, Download, Upload, RotateCcw, ShieldCheck, Building2, History } from 'lucide-react';
import { useWeighBridgeStore } from '../store/useWeighBridgeStore';
import { ROLE_DEFINITIONS, PERMISSIONS_MATRIX } from '../lib/permissions';
import { exportToJson } from '../lib/exporters';
import { validateBackupPayload } from '../lib/storage';
import { formatDateTime } from '../lib/utils';
import type { ModuleKey, WeightUnit } from '../types/domain';
import { Button, Card, Field, Input, Select, Textarea } from '../components/ui';

export function SettingsPage() {
  const { db, updateSettings, restoreDatabase, resetDemoData, addToast } = useWeighBridgeStore();
  const [tab, setTab] = useState<'profile' | 'branches' | 'roles' | 'backup' | 'audit'>('profile');
  const [form, setForm] = useState({ ...db.settings });
  const [backupErrors, setBackupErrors] = useState<string[]>([]);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings(form);
    addToast({ type: 'success', title: 'Settings saved locally', description: 'Changes apply immediately to slips, reports and defaults.' });
  };

  const handleExportBackup = () => {
    exportToJson(db, `leo-weighbridge-backup-${new Date().toISOString().slice(0, 10)}.json`);
    addToast({ type: 'success', title: 'JSON backup downloaded', description: 'Store safely for local restore.' });
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupErrors([]);
    const text = await file.text();
    const validation = validateBackupPayload(text);
    if (!validation.valid || !validation.data) {
      setBackupErrors(validation.errors);
      addToast({ type: 'error', title: 'Restore rejected', description: 'Existing data was kept untouched.' });
      return;
    }
    restoreDatabase(validation.data);
    setForm({ ...validation.data.settings });
    addToast({ type: 'success', title: 'Backup restored successfully', description: 'All local collections verified and loaded.' });
  };

  const handleReset = () => {
    if (!window.confirm('Reset all local data back to the initial LEO WeighBridge demo dataset? This overwrites your edits.')) {
      return;
    }
    resetDemoData();
    const fresh = useWeighBridgeStore.getState().db;
    setForm({ ...fresh.settings });
    addToast({ type: 'warning', title: 'Demo data reset', description: 'Initial synthetic fixtures restored.' });
  };

  const modules: ModuleKey[] = ['dashboard', 'registry', 'queue', 'second_reading', 'slips', 'shifts', 'accounts', 'communications', 'assistant', 'settings'];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-[var(--text-primary)]">Settings, Roles & Data Backup</h1>
        <p className="text-xs text-[var(--text-muted)]">
          Configure company branding, branch records, operational defaults, demo RBAC matrix, JSON backup/restore and audit history.
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'profile', label: 'Brand & Policies' },
          { id: 'branches', label: 'Branches / Sites' },
          { id: 'roles', label: 'Demo Roles Matrix' },
          { id: 'backup', label: 'Backup / Restore / Reset' },
          { id: 'audit', label: `Audit Log (${db.auditLogs.length})` },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border transition-colors ${
              tab === t.id
                ? 'bg-[#0f2342] text-white border-[#0f2342]'
                : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-color)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'profile' && (
        <Card className="p-5">
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <Field label="Company Name (Printable Slips)"><Input value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} /></Field>
              <Field label="GSTIN Demo Placeholder"><Input value={form.gstinDemoPlaceholder} onChange={(e) => setForm({ ...form, gstinDemoPlaceholder: e.target.value })} /></Field>
              <Field label="Tax Label"><Input value={form.taxLabel} onChange={(e) => setForm({ ...form, taxLabel: e.target.value })} /></Field>
              <Field label="Default Tax Rate (%)"><Input type="number" min={0} max={50} step="0.5" value={form.defaultTaxRatePercent} onChange={(e) => setForm({ ...form, defaultTaxRatePercent: Number(e.target.value) })} /></Field>
              <Field label="Default Weighment Rate (INR)"><Input type="number" min={0} value={form.defaultWeighmentRateInr} onChange={(e) => setForm({ ...form, defaultWeighmentRateInr: Number(e.target.value) })} /></Field>
              <Field label="Discrepancy Tolerance (%)"><Input type="number" min={0.5} max={50} step="0.5" value={form.discrepancyTolerancePercent} onChange={(e) => setForm({ ...form, discrepancyTolerancePercent: Number(e.target.value) })} /></Field>
              <Field label="Default Weight Unit">
                <Select value={form.defaultUnit} onChange={(e) => setForm({ ...form, defaultUnit: e.target.value as WeightUnit })}>
                  <option value="MT">MT (Metric Tonnes)</option>
                  <option value="kg">kg (Kilograms)</option>
                  <option value="qtl">qtl (Quintals)</option>
                </Select>
              </Field>
              <Field label="Working Hours Label"><Input value={form.workingHoursLabel} onChange={(e) => setForm({ ...form, workingHoursLabel: e.target.value })} /></Field>
              <Field label="Ticket Prefix"><Input value={form.ticketPrefix} onChange={(e) => setForm({ ...form, ticketPrefix: e.target.value })} /></Field>
            </div>
            <Field label="Printable Slip Watermark Text"><Input value={form.demoWatermarkText} onChange={(e) => setForm({ ...form, demoWatermarkText: e.target.value })} /></Field>
            <Field label="Printable Slip Footer Disclaimer"><Textarea value={form.slipFooterNote} onChange={(e) => setForm({ ...form, slipFooterNote: e.target.value })} /></Field>
            <div className="flex justify-end">
              <Button type="submit"><Save className="w-4 h-4" /> Save Settings</Button>
            </div>
          </form>
        </Card>
      )}

      {tab === 'branches' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {db.branches.map((b) => (
            <Card key={b.id} className="p-5 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <Building2 className="w-4 h-4 text-[#f97316]" /> {b.name}
                </div>
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[var(--bg-subtle)]">{b.code}</span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">{b.locationLabel}</p>
              <p className="text-xs text-[var(--text-muted)]">Deck: <strong>{b.weighbridgeLabel}</strong> • Capacity: <strong>{b.capacityMt} MT</strong></p>
              <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 p-2 rounded">{b.demoStatusNote}</p>
            </Card>
          ))}
        </div>
      )}

      {tab === 'roles' && (
        <Card className="overflow-hidden">
          <div className="p-4 border-b border-[var(--border-color)] flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300 bg-amber-50/60 dark:bg-amber-950/20">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <strong>Demo roles — not secure authentication.</strong> Switch roles anytime from the top header bar to test route and action guards.
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[11px]">
              <thead className="bg-[var(--bg-subtle)] text-[var(--text-muted)] uppercase">
                <tr>
                  <th className="text-left px-3 py-2.5 font-bold">Role</th>
                  {modules.map((m) => (
                    <th key={m} className="text-center px-2 py-2.5 font-bold">{m.replace('_', ' ')}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {ROLE_DEFINITIONS.map((role) => (
                  <tr key={role.id}>
                    <td className="px-3 py-2.5 font-semibold whitespace-nowrap">{role.label}</td>
                    {modules.map((m) => {
                      const acts = PERMISSIONS_MATRIX[role.id][m];
                      return (
                        <td key={m} className="px-2 py-2.5 text-center">
                          {acts.length === 0 ? (
                            <span className="text-slate-400">—</span>
                          ) : (
                            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                              {acts.length === 8 ? 'ALL' : `${acts.length}p`}
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'backup' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="p-5 space-y-3">
            <h2 className="text-sm font-bold">JSON Backup & Restore</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Local storage is not production-grade security. Export your synthetic demo state as JSON anytime; restore validates referential integrity before applying.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={handleExportBackup}>
                <Download className="w-3.5 h-3.5" /> Download JSON Backup
              </Button>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--border-color)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Restore from JSON
                <input type="file" accept=".json" onChange={handleRestoreFile} className="sr-only" />
              </label>
            </div>
            {backupErrors.length > 0 && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-xs space-y-1">
                <div className="font-bold">Backup validation failed (existing data preserved):</div>
                {backupErrors.map((err, i) => <div key={i}>• {err}</div>)}
              </div>
            )}
          </Card>

          <Card className="p-5 space-y-3 border-red-200 dark:border-red-900/60">
            <h2 className="text-sm font-bold text-red-700 dark:text-red-400">Reset Demo Data</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Restores all vehicles, customers, tickets, slips, shifts, ledger entries and settings to the default Legendary One demo dataset.
            </p>
            <Button size="sm" variant="danger" onClick={handleReset}>
              <RotateCcw className="w-3.5 h-3.5" /> Reset Demo Data
            </Button>
          </Card>
        </div>
      )}

      {tab === 'audit' && (
        <Card className="overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--border-color)] flex items-center gap-2 text-xs font-bold">
            <History className="w-4 h-4 text-[#f97316]" /> Immutable Local Audit Trail
          </div>
          <div className="divide-y divide-[var(--border-color)] max-h-[60vh] overflow-y-auto">
            {db.auditLogs.map((log) => (
              <div key={log.id} className="px-4 py-3 text-xs flex items-start justify-between gap-3">
                <div>
                  <div className="font-semibold">{log.summary}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    <span className="font-mono">{log.entityRef}</span> • {log.actorName} ({log.actorRole}) • {log.module}
                  </div>
                </div>
                <span className="text-[11px] text-[var(--text-muted)] whitespace-nowrap tabular-nums">{formatDateTime(log.timestamp)}</span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
