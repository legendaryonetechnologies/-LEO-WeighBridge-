import { CheckCircle2, Clock, AlertTriangle, FileCheck2, Receipt, XCircle } from 'lucide-react';
import type { WeighmentTicket } from '../../types/domain';
import { formatDateTime } from '../../lib/utils';

const PIPELINE_STEPS = [
  { key: 'registered', label: 'Registered' },
  { key: 'first', label: '1st Reading' },
  { key: 'second', label: '2nd & Net' },
  { key: 'slip', label: 'Slip Reviewed' },
  { key: 'billed', label: 'Billed' },
];

export function TicketPipelineBar({ ticket }: { ticket: WeighmentTicket }) {
  const isCancelled = ticket.status === 'cancelled' || ticket.status === 'reversed';
  const isHold = ticket.status === 'discrepancy_hold';

  let completedIdx = 1;
  if (ticket.status === 'pending_second_reading') completedIdx = 1;
  if (ticket.status === 'net_calculated' || isHold) completedIdx = 2;
  if (ticket.status === 'slip_reviewed') completedIdx = 3;
  if (ticket.status === 'billed') completedIdx = 4;

  return (
    <div className="flex items-center gap-1 overflow-x-auto pb-1">
      {PIPELINE_STEPS.map((step, idx) => {
        const done = !isCancelled && idx <= completedIdx;
        const active = !isCancelled && idx === completedIdx;
        return (
          <div key={step.key} className="flex items-center gap-1 shrink-0">
            <div
              className={`px-2 py-1 rounded-md text-[10px] font-semibold flex items-center gap-1 ${
                isCancelled
                  ? 'bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                  : isHold && idx === 2
                  ? 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300'
                  : active
                  ? 'bg-[#f97316] text-white'
                  : done
                  ? 'bg-[#0f2342] text-white dark:bg-blue-900'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
              }`}
            >
              {isHold && idx === 2 ? (
                <AlertTriangle className="w-3 h-3" />
              ) : done ? (
                <CheckCircle2 className="w-3 h-3" />
              ) : (
                <Clock className="w-3 h-3" />
              )}
              {step.label}
            </div>
            {idx < PIPELINE_STEPS.length - 1 && (
              <div className="w-3 h-0.5 bg-[var(--border-color)] shrink-0" />
            )}
          </div>
        );
      })}
      {isCancelled && (
        <span className="ml-1 inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
          <XCircle className="w-3 h-3" /> {ticket.status.toUpperCase()}
        </span>
      )}
    </div>
  );
}

export function TicketTimelineList({ ticket }: { ticket: WeighmentTicket }) {
  return (
    <div className="space-y-3">
      {ticket.timeline.map((ev, i) => (
        <div key={ev.id} className="flex gap-3 relative">
          {i < ticket.timeline.length - 1 && (
            <div className="absolute left-[11px] top-6 bottom-[-12px] w-px bg-[var(--border-color)]" />
          )}
          <div className="w-6 h-6 rounded-full bg-[#0f2342] dark:bg-[#f97316] text-white flex items-center justify-center shrink-0 mt-0.5">
            {ev.stage.toLowerCase().includes('hold') ? (
              <AlertTriangle className="w-3 h-3" />
            ) : ev.stage.toLowerCase().includes('slip') ? (
              <FileCheck2 className="w-3 h-3" />
            ) : ev.stage.toLowerCase().includes('bill') ? (
              <Receipt className="w-3 h-3" />
            ) : (
              <CheckCircle2 className="w-3 h-3" />
            )}
          </div>
          <div className="flex-1 min-w-0 pb-1">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-bold text-[var(--text-primary)]">{ev.stage}</span>
              <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                {formatDateTime(ev.timestamp)}
              </span>
            </div>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">{ev.note}</p>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">By: {ev.actorName}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
