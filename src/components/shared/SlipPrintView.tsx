import { Printer } from 'lucide-react';
import type { WeightSlip } from '../../types/domain';
import { useWeighBridgeStore } from '../../store/useWeighBridgeStore';
import { formatDateTime, formatINR } from '../../lib/utils';
import { formatWeight } from '../../lib/calculations';
import { BrandLogo, Button, StatusBadge } from '../ui';

export function SlipPrintView({ slip, onAfterPrint }: { slip: WeightSlip; onAfterPrint?: () => void }) {
  const { db, markSlipPrinted, addToast } = useWeighBridgeStore();
  const branch = db.branches.find((b) => b.id === slip.branchId);
  const { settings } = db;

  const handlePrint = () => {
    markSlipPrinted(slip.id);
    addToast({ type: 'info', title: 'Print dialog triggered', description: `${slip.slipNumber} marked as printed locally.` });
    setTimeout(() => {
      window.print();
      onAfterPrint?.();
    }, 100);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 no-print">
        <div className="flex items-center gap-2">
          <StatusBadge status={slip.printStatus} />
          <span className="text-xs text-[var(--text-muted)]">Version v{slip.version} • Printed {slip.printCount}x</span>
        </div>
        <Button size="sm" onClick={handlePrint}>
          <Printer className="w-3.5 h-3.5" /> Print / Save PDF (Demo)
        </Button>
      </div>

      <div className="relative overflow-hidden rounded-xl border-2 border-[#0f2342] bg-white text-slate-900 p-6 print-card">
        {/* Diagonal Demo Watermark */}
        <div className="pointer-events-none select-none absolute inset-0 flex items-center justify-center overflow-hidden">
          <span className="rotate-[-28deg] text-3xl sm:text-4xl font-black tracking-widest text-slate-200/60 uppercase whitespace-nowrap">
            {settings.demoWatermarkText}
          </span>
        </div>

        <div className="relative z-10 space-y-5">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#0f2342] pb-4">
            <BrandLogo />
            <div className="text-right text-xs">
              <div className="font-bold text-[#0f2342] text-sm">{settings.companyName}</div>
              <div className="text-slate-600">{branch?.name} — {branch?.locationLabel}</div>
              <div className="text-slate-500">{settings.taxLabel} Ref: {settings.gstinDemoPlaceholder}</div>
            </div>
          </div>

          {/* Slip Title */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#f4f6f9] px-4 py-2.5 rounded-lg border border-slate-200">
            <div>
              <div className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">Weighment Slip (Demo)</div>
              <div className="text-lg font-extrabold text-[#0f2342] weight-readout">{slip.slipNumber}</div>
            </div>
            <div className="text-right text-xs">
              <div><span className="text-slate-500">Ticket:</span> <span className="font-semibold">{slip.ticketId}</span></div>
              <div><span className="text-slate-500">Invoice Ref:</span> <span className="font-semibold">{slip.invoiceReference}</span></div>
              <div><span className="text-slate-500">Approved:</span> {formatDateTime(slip.approvedAt)}</div>
            </div>
          </div>

          {/* Details Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-lg border border-slate-200 space-y-1">
              <div><span className="text-slate-500">Customer Alias:</span> <strong className="text-slate-900">{slip.customerAlias}</strong></div>
              <div><span className="text-slate-500">Vehicle Placeholder:</span> <strong className="font-mono">{slip.vehiclePlaceholder}</strong></div>
              <div><span className="text-slate-500">Material:</span> <strong>{slip.materialLabel}</strong></div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 space-y-1">
              <div><span className="text-slate-500">Source:</span> <strong>{slip.sourceLabel}</strong></div>
              <div><span className="text-slate-500">Destination:</span> <strong>{slip.destinationLabel}</strong></div>
              <div><span className="text-slate-500">Deck / Scale (Demo):</span> <strong>{branch?.weighbridgeLabel ?? 'Demo Deck'}</strong></div>
            </div>
          </div>

          {/* Large Weight Summary */}
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-[11px] font-semibold text-slate-500 uppercase">Gross Weight</div>
              <div className="text-xl font-black text-[#0f2342] weight-readout mt-1">{formatWeight(slip.grossKg, slip.unit)}</div>
              <div className="text-[11px] text-slate-500">{slip.grossKg.toLocaleString('en-IN')} kg</div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-[11px] font-semibold text-slate-500 uppercase">Tare Weight</div>
              <div className="text-xl font-black text-[#0f2342] weight-readout mt-1">{formatWeight(slip.tareKg, slip.unit)}</div>
              <div className="text-[11px] text-slate-500">{slip.tareKg.toLocaleString('en-IN')} kg</div>
            </div>
            <div className="p-3 rounded-lg bg-orange-50 border-2 border-[#f97316]">
              <div className="text-[11px] font-bold text-[#ea580c] uppercase">Net Weight</div>
              <div className="text-xl font-black text-[#0f2342] weight-readout mt-1">{formatWeight(slip.netKg, slip.unit)}</div>
              <div className="text-[11px] text-slate-600">{slip.netKg.toLocaleString('en-IN')} kg</div>
            </div>
          </div>

          {/* Billing Summary */}
          <div className="border-t border-slate-200 pt-3 flex flex-col sm:flex-row justify-between gap-4 text-xs">
            <div className="space-y-1">
              <div className="text-slate-500">Approved By: <strong className="text-slate-800">{slip.approvedBy}</strong></div>
              <div className="text-slate-500">Rate Basis: {slip.rateMode === 'per_mt' ? 'Per MT' : 'Per Weighment'} @ {formatINR(slip.rateInr)}</div>
              {slip.reversedReason && (
                <div className="text-red-700 font-semibold mt-1">
                  REVERSED (v{slip.version}): {slip.reversedReason}
                </div>
              )}
            </div>
            <div className="w-full sm:w-64 space-y-1 tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-500">Subtotal:</span>
                <span>{formatINR(slip.subtotalInr, settings.currencySymbol)}</span>
              </div>
              {slip.discountInr > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount:</span>
                  <span>-{formatINR(slip.discountInr, settings.currencySymbol)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">{settings.taxLabel} ({slip.taxRatePercent}%):</span>
                <span>{formatINR(slip.taxAmountInr, settings.currencySymbol)}</span>
              </div>
              <div className="flex justify-between font-extrabold text-sm text-[#0f2342] border-t border-slate-300 pt-1">
                <span>Total Charge:</span>
                <span>{formatINR(slip.totalChargeInr, settings.currencySymbol)}</span>
              </div>
            </div>
          </div>

          {/* Disclaimer Footer */}
          <div className="border-t border-dashed border-slate-300 pt-3 text-[10px] text-slate-500 flex flex-wrap justify-between gap-2">
            <span>{settings.slipFooterNote}</span>
            <span className="font-semibold text-[#0f2342]">Powered by Legendary One • {settings.tagline}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
