import React, { useState } from 'react';
import { X, CheckCircle2, AlertCircle, AlertTriangle, Info, Inbox } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useWeighBridgeStore } from '../../store/useWeighBridgeStore';

/* ---- BrandLogo ---- */
export function BrandLogo({
  className,
  compact = false,
  darkBg = false,
}: {
  className?: string;
  compact?: boolean;
  darkBg?: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className={cn('flex items-center gap-2.5 select-none', className)}>
      {!imgFailed ? (
        <img
          src="/logo.png"
          alt="Legendary One Logo"
          onError={() => setImgFailed(true)}
          className="h-9 w-9 rounded-lg object-contain bg-white p-0.5 shrink-0 border border-slate-200/60"
        />
      ) : (
        <div className="h-9 w-9 rounded-lg bg-[#f97316] text-white font-bold flex items-center justify-center shrink-0 text-sm">
          LO
        </div>
      )}
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div className={cn('font-bold tracking-tight text-sm truncate', darkBg ? 'text-white' : 'text-slate-900 dark:text-white')}>
            LEO WeighBridge
          </div>
          <div className={cn('text-[11px] truncate', darkBg ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400')}>
            Powered by Legendary One
          </div>
        </div>
      )}
    </div>
  );
}

/* ---- Button ---- */
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  ...props
}: ButtonProps) {
  const variants = {
    primary: 'bg-[#f97316] hover:bg-[#ea580c] text-white shadow-sm disabled:opacity-50',
    secondary: 'bg-[#0f2342] hover:bg-[#16325c] text-white dark:bg-[#1e3a6d] dark:hover:bg-[#284b8a] disabled:opacity-50',
    outline: 'border border-[var(--border-color)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] disabled:opacity-50',
    ghost: 'hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50',
    danger: 'bg-red-600 hover:bg-red-700 text-white shadow-sm disabled:opacity-50',
  };
  const sizes = {
    sm: 'px-2.5 py-1.5 text-xs gap-1.5 rounded-md',
    md: 'px-3.5 py-2 text-sm gap-2 rounded-lg',
    lg: 'px-5 py-2.5 text-sm font-semibold gap-2 rounded-lg',
  };
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center font-medium transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    />
  );
}

/* ---- Badge & StatusBadge ---- */
export function Badge({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide',
        className
      )}
    >
      {children}
    </span>
  );
}

const STATUS_STYLE_MAP: Record<string, { label: string; className: string }> = {
  pending_second_reading: {
    label: 'Pending 2nd Reading',
    className: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  },
  net_calculated: {
    label: 'Net Calculated',
    className: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300',
  },
  discrepancy_hold: {
    label: 'Discrepancy Hold',
    className: 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300',
  },
  slip_reviewed: {
    label: 'Slip Reviewed',
    className: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300',
  },
  billed: {
    label: 'Billed',
    className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  cancelled: {
    label: 'Cancelled',
    className: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
  reversed: {
    label: 'Reversed',
    className: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
  },
  unprinted: { label: 'Unprinted', className: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' },
  printed: { label: 'Printed', className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' },
  reprinted: { label: 'Reprinted', className: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300' },
  voided: { label: 'Voided / Reversed', className: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300' },
  open: { label: 'Open', className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' },
  pending_approval: { label: 'Pending Approval', className: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' },
  closed: { label: 'Closed', className: 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200' },
  reopened: { label: 'Reopened', className: 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300' },
  paid: { label: 'Paid', className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' },
  partial: { label: 'Partial', className: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' },
  unpaid: { label: 'Unpaid', className: 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300' },
  draft: { label: 'Draft', className: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  copied_demo: { label: 'Copied (Demo)', className: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300' },
  marked_simulated: { label: 'Simulated Log', className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' },
  active: { label: 'Active', className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' },
  inactive: { label: 'Archived', className: 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400' },
  pending: { label: 'Pending', className: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' },
  approved: { label: 'Approved', className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' },
  rejected: { label: 'Rejected', className: 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300' },
};

export function StatusBadge({ status }: { status: string }) {
  const def = STATUS_STYLE_MAP[status] ?? {
    label: status.replace(/_/g, ' '),
    className: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  };
  return <Badge className={def.className}>{def.label}</Badge>;
}

/* ---- Card ---- */
export function Card({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn('wb-card', className)}>{children}</div>;
}

/* ---- Form Controls ---- */
export function Field({
  label,
  required,
  error,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <label className="block text-xs font-semibold text-[var(--text-secondary)]">
        {label}
        {required && <span className="text-red-500 ml-0.5">*</span>}
      </label>
      {children}
      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
      {!error && hint && <p className="text-[11px] text-[var(--text-muted)]">{hint}</p>}
    </div>
  );
}

const inputBase =
  'w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:border-[#f97316] disabled:opacity-60';

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(inputBase, className)} {...props} />;
}

export function Select({ className, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn(inputBase, className)} {...props} />;
}

export function Textarea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(inputBase, 'min-h-[76px] resize-y', className)} {...props} />;
}

/* ---- Modal ---- */
export function Modal({
  open,
  onClose,
  title,
  subtitle,
  size = 'lg',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: 'md' | 'lg' | 'xl';
  children: React.ReactNode;
}) {
  if (!open) return null;
  const maxW = size === 'md' ? 'max-w-lg' : size === 'xl' ? 'max-w-4xl' : 'max-w-2xl';
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[1px] no-print"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={cn('wb-card w-full shadow-2xl max-h-[90vh] flex flex-col', maxW)}>
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[var(--border-color)]">
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)]">{title}</h2>
            {subtitle && <p className="text-xs text-[var(--text-muted)] mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
}

/* ---- Drawer ---- */
export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 no-print"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-[var(--bg-surface)] border-l border-[var(--border-color)] h-full shadow-2xl flex flex-col">
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[var(--border-color)] bg-[#0f2342] text-white">
          <div>
            <h2 className="text-base font-bold">{title}</h2>
            {subtitle && <p className="text-xs text-slate-300 mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            aria-label="Close drawer"
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
}

/* ---- EmptyState ---- */
export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
      <div className="w-12 h-12 rounded-xl bg-[var(--bg-subtle)] flex items-center justify-center text-[var(--text-muted)] mb-3">
        <Inbox className="w-6 h-6" />
      </div>
      <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
      <p className="text-xs text-[var(--text-muted)] max-w-sm mt-1">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/* ---- ToastContainer ---- */
export function ToastContainer() {
  const { toasts, dismissToast } = useWeighBridgeStore();
  if (toasts.length === 0) return null;

  const iconMap = {
    success: <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />,
    error: <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />,
    warning: <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />,
    info: <Info className="w-4 h-4 text-blue-500 shrink-0" />,
  };

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 w-80 max-w-[calc(100vw-2rem)] no-print">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="wb-card p-3 shadow-xl flex items-start gap-2.5 border-l-4"
          style={{
            borderLeftColor:
              t.type === 'success' ? '#10b981' : t.type === 'error' ? '#ef4444' : t.type === 'warning' ? '#f59e0b' : '#3b82f6',
          }}
        >
          {iconMap[t.type]}
          <div className="flex-1 min-w-0">
            <div className="text-xs font-semibold text-[var(--text-primary)]">{t.title}</div>
            {t.description && <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{t.description}</div>}
          </div>
          <button
            onClick={() => dismissToast(t.id)}
            aria-label="Dismiss notification"
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
