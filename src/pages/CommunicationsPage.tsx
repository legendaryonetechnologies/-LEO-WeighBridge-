import React, { useState } from 'react';
import { Copy, CheckCircle2, Plus, MessageSquare, AlertTriangle } from 'lucide-react';
import { useWeighBridgeStore } from '../store/useWeighBridgeStore';
import { formatDateTime } from '../lib/utils';
import type { CommunicationDraft } from '../types/domain';
import { Button, Card, Field, Input, Modal, Select, StatusBadge, Textarea } from '../components/ui';

export function CommunicationsPage() {
  const { db, addCommunicationDraft, updateCommunicationStatus, addToast } = useWeighBridgeStore();
  const [newOpen, setNewOpen] = useState(false);
  const [form, setForm] = useState({
    eventType: 'slip_issued' as CommunicationDraft['eventType'],
    recipientAlias: 'Dispatch Contact (Demo)',
    relatedRef: db.slips[0]?.slipNumber ?? 'SLP-2612-001',
    message: db.settings.whatsappTemplates.slip_issued,
  });

  const handleCopy = async (draft: CommunicationDraft) => {
    try {
      await navigator.clipboard.writeText(draft.message);
      updateCommunicationStatus(draft.id, 'copied_demo');
      addToast({ type: 'info', title: 'Draft copied to clipboard', description: 'Simulated local action — nothing was sent externally.' });
    } catch {
      addToast({ type: 'warning', title: 'Clipboard unavailable', description: 'Select and copy the draft text manually.' });
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    addCommunicationDraft({
      branchId: db.settings.activeBranchId === 'ALL' ? db.branches[0]?.id ?? 'br-cbe' : db.settings.activeBranchId,
      eventType: form.eventType,
      recipientAlias: form.recipientAlias,
      relatedRef: form.relatedRef,
      message: form.message,
      status: 'draft',
    });
    addToast({ type: 'success', title: 'Local notification draft created' });
    setNewOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)]">WhatsApp Notification Demo</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Local message draft preview only — never sends WhatsApp messages or accesses external messaging services.
          </p>
        </div>
        <Button size="sm" onClick={() => setNewOpen(true)}>
          <Plus className="w-3.5 h-3.5" /> New Draft Preview
        </Button>
      </div>

      <Card className="p-3.5 border-l-4 border-l-amber-500 bg-amber-50/50 dark:bg-amber-950/20 flex items-center gap-2.5 text-xs text-amber-900 dark:text-amber-200">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        <span>
          <strong>Simulation notice:</strong> All entries below are fictional local drafts with placeholder recipient aliases. No external delivery occurs.
        </span>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {db.communications.map((draft) => (
          <Card key={draft.id} className="p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-[var(--text-primary)]">{draft.recipientAlias}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Ref: <span className="font-mono">{draft.relatedRef}</span> • {formatDateTime(draft.createdAt)}
                  </div>
                </div>
              </div>
              <StatusBadge status={draft.status} />
            </div>

            <div className="p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900 text-xs text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed">
              {draft.message}
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => handleCopy(draft)}>
                <Copy className="w-3.5 h-3.5" /> Copy Draft
              </Button>
              {draft.status !== 'marked_simulated' && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    updateCommunicationStatus(draft.id, 'marked_simulated');
                    addToast({ type: 'success', title: 'Marked as simulated locally', description: 'No external message was sent.' });
                  }}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Mark Simulated
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>

      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="Create Local Notification Draft (Demo)">
        <form onSubmit={handleCreate} className="space-y-4">
          <Field label="Event Type">
            <Select
              value={form.eventType}
              onChange={(e) => {
                const ev = e.target.value as CommunicationDraft['eventType'];
                const tpl =
                  ev === 'invoice_due'
                    ? db.settings.whatsappTemplates.invoice_due
                    : ev === 'discrepancy_hold'
                    ? db.settings.whatsappTemplates.discrepancy_hold
                    : ev === 'shift_closed'
                    ? db.settings.whatsappTemplates.shift_closed
                    : db.settings.whatsappTemplates.slip_issued;
                setForm({ ...form, eventType: ev, message: tpl });
              }}
            >
              <option value="slip_issued">Slip Issued</option>
              <option value="invoice_due">Invoice Due Reminder</option>
              <option value="discrepancy_hold">Discrepancy Hold Alert</option>
              <option value="shift_closed">Shift Closed Summary</option>
            </Select>
          </Field>
          <Field label="Recipient Alias (no real phone required)" required>
            <Input value={form.recipientAlias} onChange={(e) => setForm({ ...form, recipientAlias: e.target.value })} required />
          </Field>
          <Field label="Related Reference">
            <Input value={form.relatedRef} onChange={(e) => setForm({ ...form, relatedRef: e.target.value })} />
          </Field>
          <Field label="Draft Message Preview" required>
            <Textarea value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} required />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setNewOpen(false)}>Cancel</Button>
            <Button type="submit">Save Local Draft</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
