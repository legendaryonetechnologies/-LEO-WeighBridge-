import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  Scale,
  Clock,
  Wallet,
  AlertTriangle,
  Plus,
  ArrowRight,
  CheckCircle2,
  Truck,
  FileCheck2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
} from 'recharts';
import { useWeighBridgeStore } from '../store/useWeighBridgeStore';
import { convertFromKg } from '../lib/calculations';
import { formatDateTime, formatINR, roundMoney } from '../lib/utils';
import { Button, Card, StatusBadge } from '../components/ui';
import { TicketPipelineBar } from '../components/shared/TicketTimeline';

const CHART_COLORS = ['#0f2342', '#f97316', '#2563eb', '#10b981', '#ef4444', '#64748b'];

export function DashboardPage() {
  const { db } = useWeighBridgeStore();
  const navigate = useNavigate();
  const branchId = db.settings.activeBranchId;

  const data = useMemo(() => {
    const tickets = db.tickets.filter((t) => !t.archived && (branchId === 'ALL' || t.branchId === branchId));
    const ledger = db.ledger.filter((l) => l.status !== 'voided' && (branchId === 'ALL' || l.branchId === branchId));
    const shifts = db.shifts.filter((s) => branchId === 'ALL' || s.branchId === branchId);

    const validNetTickets = tickets.filter(
      (t) => typeof t.netKg === 'number' && !['cancelled', 'reversed'].includes(t.status)
    );
    const totalNetKg = validNetTickets.reduce((s, t) => s + (t.netKg ?? 0), 0);
    const pendingSecond = tickets.filter((t) => t.status === 'pending_second_reading');
    const holds = tickets.filter((t) => t.status === 'discrepancy_hold');
    const readyForSlip = tickets.filter((t) => t.status === 'net_calculated');

    const totalBilled = roundMoney(ledger.reduce((s, l) => s + l.feeInr, 0));
    const totalPaid = roundMoney(ledger.reduce((s, l) => s + l.paymentInr, 0));
    const clientBalance = roundMoney(totalBilled - totalPaid);

    const totalVariance = roundMoney(shifts.reduce((s, sh) => s + sh.varianceInr, 0));
    const openShifts = shifts.filter((s) => s.status === 'open' || s.status === 'reopened').length;
    const pendingShiftApprovals = shifts.filter((s) => s.status === 'pending_approval').length;

    // Status distribution for Pie chart
    const statusMap = new Map<string, number>();
    for (const t of tickets) {
      statusMap.set(t.status, (statusMap.get(t.status) ?? 0) + 1);
    }
    const statusData = Array.from(statusMap.entries()).map(([status, value]) => ({
      name: status.replace(/_/g, ' '),
      value,
    }));

    // Material net tonnage for Bar chart
    const matMap = new Map<string, number>();
    for (const t of validNetTickets) {
      const short = t.materialLabel.split(' ').slice(0, 2).join(' ');
      matMap.set(short, Math.round(((matMap.get(short) ?? 0) + convertFromKg(t.netKg ?? 0, 'MT')) * 100) / 100);
    }
    const materialData = Array.from(matMap.entries())
      .map(([material, mt]) => ({ material, mt }))
      .sort((a, b) => b.mt - a.mt)
      .slice(0, 6);

    return {
      tickets,
      shifts,
      totalTransactions: tickets.length,
      validNetCount: validNetTickets.length,
      totalNetMt: convertFromKg(totalNetKg, 'MT'),
      pendingSecond,
      holds,
      readyForSlip,
      clientBalance,
      totalBilled,
      totalVariance,
      openShifts,
      pendingShiftApprovals,
      statusData,
      materialData,
    };
  }, [db.tickets, db.ledger, db.shifts, branchId]);

  const branchLabel =
    branchId === 'ALL'
      ? 'All Branches'
      : db.branches.find((b) => b.id === branchId)?.name ?? 'Selected Branch';

  const kpis = [
    {
      label: 'Transactions',
      value: String(data.totalTransactions),
      sub: `${data.validNetCount} with net weight recorded`,
      icon: Activity,
      accent: 'text-[#0f2342] dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50',
      to: '/queue',
    },
    {
      label: 'Net Weight Recorded',
      value: `${data.totalNetMt.toFixed(2)} MT`,
      sub: 'Excludes cancelled & reversed',
      icon: Scale,
      accent: 'text-[#ea580c] dark:text-orange-300 bg-orange-50 dark:bg-orange-950/50',
      to: '/accounts?tab=reports',
    },
    {
      label: 'Pending 2nd Reading',
      value: String(data.pendingSecond.length),
      sub: `${data.holds.length} on discrepancy hold`,
      icon: Clock,
      accent: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50',
      to: '/queue?status=pending_second_reading',
    },
    {
      label: 'Client Balances',
      value: formatINR(data.clientBalance, db.settings.currencySymbol),
      sub: `of ${formatINR(data.totalBilled, db.settings.currencySymbol)} billed`,
      icon: Wallet,
      accent: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50',
      to: '/accounts',
    },
    {
      label: 'Shift Variances',
      value: formatINR(data.totalVariance, db.settings.currencySymbol),
      sub: `${data.openShifts} open • ${data.pendingShiftApprovals} pending approval`,
      icon: AlertTriangle,
      accent:
        data.totalVariance === 0
          ? 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800'
          : 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50',
      to: '/shifts',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-xl bg-[#0f2342] text-white p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-orange-400">
            Operational Overview • {branchLabel}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold mt-0.5 tracking-tight">
            LEO WeighBridge Dashboard
          </h1>
          <p className="text-xs text-slate-300 mt-1 max-w-2xl">
            Simulated commercial weighbridge records — no live scale hardware, telemetry or official metrology certification.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <Button variant="outline" size="sm" className="bg-white/10 text-white border-white/20 hover:bg-white/20" onClick={() => navigate('/registry')}>
            <Truck className="w-3.5 h-3.5" /> Register Vehicle
          </Button>
          <Button size="sm" onClick={() => navigate('/queue?new=1')}>
            <Plus className="w-3.5 h-3.5" /> New 1st Reading
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Link
              key={kpi.label}
              to={kpi.to}
              className="wb-card p-4 hover:border-[#f97316] transition-all group flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-muted)]">{kpi.label}</span>
                <div className={`p-2 rounded-lg ${kpi.accent}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3">
                <div className="text-2xl font-extrabold weight-readout text-[var(--text-primary)] group-hover:text-[#ea580c] dark:group-hover:text-orange-400 transition-colors">
                  {kpi.value}
                </div>
                <div className="text-[11px] text-[var(--text-muted)] mt-1">{kpi.sub}</div>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Actionable Workflow Strip */}
      <Card className="p-4 border-l-4 border-l-[#f97316]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="text-xs">
            <span className="font-bold text-[var(--text-primary)]">Primary End-to-End Workflow:</span>{' '}
            <span className="text-[var(--text-secondary)]">
              Register vehicle → 1st reading → 2nd reading & net calc → Approve slip → Issue bill & close shift
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => navigate('/second-reading')}>
              <Scale className="w-3.5 h-3.5" /> Second Reading ({data.pendingSecond.length})
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate('/slips')}>
              <FileCheck2 className="w-3.5 h-3.5" /> Issue Slips ({data.readyForSlip.length})
            </Button>
            <Button size="sm" variant="secondary" onClick={() => navigate('/shifts')}>
              <CheckCircle2 className="w-3.5 h-3.5" /> Close Shift
            </Button>
          </div>
        </div>
      </Card>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="p-4 lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">Recorded Net Weight by Material (MT)</h2>
              <p className="text-[11px] text-[var(--text-muted)]">Derived from valid non-cancelled tickets</p>
            </div>
            <Link to="/accounts?tab=reports" className="text-xs font-semibold text-[#f97316] hover:underline flex items-center gap-1">
              Full Report <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="h-64 w-full">
            {data.materialData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.materialData} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                  <XAxis dataKey="material" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="mt" name="Net Weight (MT)" fill="#0f2342" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-[var(--text-muted)]">
                No completed net weight records for this branch scope yet.
              </div>
            )}
          </div>
        </Card>

        <Card className="p-4">
          <div className="mb-3">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">Ticket Status Distribution</h2>
            <p className="text-[11px] text-[var(--text-muted)]">Denominator: {data.totalTransactions} active ticket(s)</p>
          </div>
          <div className="h-64 w-full">
            {data.statusData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.statusData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={78}
                    paddingAngle={2}
                  >
                    {data.statusData.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-[var(--text-muted)]">No tickets recorded.</div>
            )}
          </div>
        </Card>
      </div>

      {/* Bottom Operational Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--border-color)] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold">Active Queue & Exceptions</h2>
              <p className="text-[11px] text-[var(--text-muted)]">Tickets requiring 2nd reading or supervisor hold review</p>
            </div>
            <Link to="/queue" className="text-xs font-semibold text-[#f97316] hover:underline">Open Queue</Link>
          </div>
          <div className="divide-y divide-[var(--border-color)]">
            {[...data.holds, ...data.pendingSecond, ...data.readyForSlip].slice(0, 5).map((t) => (
              <div key={t.id} className="p-3.5 hover:bg-[var(--bg-subtle)]/50 transition-colors space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-2">
                      <span className="font-mono">{t.ticketId}</span>
                      <span className="text-[var(--text-muted)]">•</span>
                      <span>{t.vehiclePlaceholder}</span>
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      {t.customerAlias} • {t.materialLabel}
                    </div>
                  </div>
                  <StatusBadge status={t.status} />
                </div>
                <TicketPipelineBar ticket={t} />
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--text-muted)] tabular-nums">
                    1st Reading: <strong>{t.firstReadingKg.toLocaleString('en-IN')} kg</strong> ({t.readingType === 'gross_first' ? 'Gross' : 'Tare'})
                  </span>
                  <Link
                    to={t.status === 'net_calculated' ? '/slips' : `/second-reading?ticket=${t.id}`}
                    className="font-semibold text-[#f97316] hover:underline"
                  >
                    {t.status === 'net_calculated' ? 'Issue Slip →' : t.status === 'discrepancy_hold' ? 'Review Hold →' : 'Record 2nd →'}
                  </Link>
                </div>
              </div>
            ))}
            {data.pendingSecond.length === 0 && data.holds.length === 0 && data.readyForSlip.length === 0 && (
              <div className="p-6 text-center text-xs text-[var(--text-muted)]">
                Queue is completely clear! Use "New 1st Reading" above to start a transaction.
              </div>
            )}
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--border-color)] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold">Recent Audit Activity</h2>
              <p className="text-[11px] text-[var(--text-muted)]">Immutable local journal of weighbridge actions</p>
            </div>
            <Link to="/settings" className="text-xs font-semibold text-[#f97316] hover:underline">Full Log</Link>
          </div>
          <div className="divide-y divide-[var(--border-color)]">
            {db.auditLogs.slice(0, 6).map((log) => (
              <div key={log.id} className="px-4 py-3 flex items-start justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-[var(--text-primary)] truncate">{log.summary}</div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                    <span className="font-mono">{log.entityRef}</span> • {log.actorName} ({log.module})
                  </div>
                </div>
                <span className="text-[11px] text-[var(--text-muted)] whitespace-nowrap tabular-nums">
                  {formatDateTime(log.timestamp)}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
