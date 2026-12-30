import React, { useMemo, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Truck,
  ClipboardList,
  Scale,
  FileCheck2,
  Clock3,
  BookOpenCheck,
  MessageSquare,
  Bot,
  Settings,
  Menu,
  X,
  Search,
  Sun,
  Moon,
  Bell,
  Building2,
  ShieldCheck,
  ChevronRight,
} from 'lucide-react';
import { useWeighBridgeStore } from '../../store/useWeighBridgeStore';
import { canAccessModule, ROLE_DEFINITIONS, getRoleLabel } from '../../lib/permissions';
import type { ModuleKey, RoleId } from '../../types/domain';
import { BrandLogo, Modal, StatusBadge } from '../ui';
import { cn } from '../../lib/utils';

interface NavGroup {
  label: string;
  items: Array<{
    key: ModuleKey;
    label: string;
    to: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [{ key: 'dashboard', label: 'Dashboard', to: '/', icon: LayoutDashboard }],
  },
  {
    label: 'Operations',
    items: [
      { key: 'registry', label: '01. Vehicle & Customer Registry', to: '/registry', icon: Truck },
      { key: 'queue', label: '02. Weighment Queue', to: '/queue', icon: ClipboardList },
      { key: 'second_reading', label: '03. Second Reading & Net Weight', to: '/second-reading', icon: Scale },
      { key: 'slips', label: '04. Slip & Transaction Desk', to: '/slips', icon: FileCheck2 },
    ],
  },
  {
    label: 'Control & Finance',
    items: [
      { key: 'shifts', label: '05. Shift & Adjustments', to: '/shifts', icon: Clock3 },
      { key: 'accounts', label: '06. Accounts & Reports', to: '/accounts', icon: BookOpenCheck },
    ],
  },
  {
    label: 'Tools & System',
    items: [
      { key: 'communications', label: 'Notifications Demo', to: '/communications', icon: MessageSquare },
      { key: 'assistant', label: 'Local AI Assistant', to: '/assistant', icon: Bot },
      { key: 'settings', label: 'Settings & Backup', to: '/settings', icon: Settings },
    ],
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { db, setActiveBranch, setActiveRole, toggleTheme, addToast } = useWeighBridgeStore();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const { settings } = db;
  const activeRole = settings.activeRole;

  const pendingCount = useMemo(
    () =>
      db.tickets.filter(
        (t) =>
          !t.archived &&
          (settings.activeBranchId === 'ALL' || t.branchId === settings.activeBranchId) &&
          (t.status === 'pending_second_reading' || t.status === 'discrepancy_hold')
      ).length,
    [db.tickets, settings.activeBranchId]
  );

  const notifications = useMemo(() => {
    const holds = db.tickets
      .filter((t) => !t.archived && t.status === 'discrepancy_hold')
      .map((t) => ({ id: t.id, title: `Discrepancy Hold: ${t.ticketId}`, sub: t.discrepancyReason ?? t.vehiclePlaceholder, to: `/second-reading?ticket=${t.id}`, type: 'hold' }));
    const pendingShifts = db.shifts
      .filter((s) => s.status === 'pending_approval')
      .map((s) => ({ id: s.id, title: `Shift Approval Needed: ${s.shiftCode}`, sub: s.reason, to: '/shifts', type: 'shift' }));
    const unprinted = db.slips
      .filter((s) => s.printStatus === 'unprinted')
      .map((s) => ({ id: s.id, title: `Unprinted Slip: ${s.slipNumber}`, sub: `${s.customerAlias} • ${s.ticketId}`, to: '/slips', type: 'slip' }));
    return [...holds, ...pendingShifts, ...unprinted].slice(0, 6);
  }, [db.tickets, db.shifts, db.slips]);

  const currentBreadcrumb = useMemo(() => {
    for (const grp of NAV_GROUPS) {
      const hit = grp.items.find((i) => (i.to === '/' ? location.pathname === '/' : location.pathname.startsWith(i.to)));
      if (hit) return { group: grp.label, page: hit.label };
    }
    return { group: 'Workspace', page: 'LEO WeighBridge' };
  }, [location.pathname]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { tickets: [], vehicles: [], customers: [], slips: [] };
    return {
      tickets: db.tickets
        .filter((t) => `${t.ticketId} ${t.vehiclePlaceholder} ${t.customerAlias} ${t.materialLabel}`.toLowerCase().includes(q))
        .slice(0, 4),
      vehicles: db.vehicles
        .filter((v) => `${v.vehiclePlaceholder} ${v.reference} ${v.customerAlias} ${v.driverAlias}`.toLowerCase().includes(q))
        .slice(0, 4),
      customers: db.customers
        .filter((c) => `${c.name} ${c.aliasCode}`.toLowerCase().includes(q))
        .slice(0, 3),
      slips: db.slips
        .filter((s) => `${s.slipNumber} ${s.ticketId} ${s.invoiceReference}`.toLowerCase().includes(q))
        .slice(0, 3),
    };
  }, [searchQuery, db]);

  const handleRoleChange = (role: RoleId) => {
    setActiveRole(role);
    addToast({
      type: 'info',
      title: `Switched demo role: ${getRoleLabel(role)}`,
      description: 'Demo roles — not secure authentication.',
    });
  };

  return (
    <div className="min-h-screen flex bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 lg:hidden no-print"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed lg:sticky top-0 left-0 z-50 h-screen flex flex-col bg-[#0f2342] text-white border-r border-slate-800/80 transition-all duration-200 no-print shrink-0',
          collapsed ? 'w-[72px]' : 'w-64',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
          <NavLink to="/" className="min-w-0">
            <BrandLogo compact={collapsed} darkBg />
          </NavLink>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 rounded hover:bg-white/10 cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {NAV_GROUPS.map((group) => {
            const visibleItems = group.items.filter((item) => canAccessModule(activeRole, item.key));
            if (visibleItems.length === 0) return null;
            return (
              <div key={group.label}>
                {!collapsed && (
                  <div className="px-2.5 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {group.label}
                  </div>
                )}
                <div className="space-y-0.5">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.key}
                        to={item.to}
                        end={item.to === '/'}
                        onClick={() => setSidebarOpen(false)}
                        title={collapsed ? item.label : undefined}
                        className={({ isActive }) =>
                          cn(
                            'flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors',
                            isActive
                              ? 'bg-[#f97316] text-white shadow-sm'
                              : 'text-slate-200 hover:bg-white/10 hover:text-white',
                            collapsed && 'justify-center px-0'
                          )
                        }
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                        {!collapsed && item.key === 'queue' && pendingCount > 0 && (
                          <span className="ml-auto bg-white/20 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                            {pendingCount}
                          </span>
                        )}
                      </NavLink>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10">
          {!collapsed ? (
            <div className="rounded-lg bg-white/5 p-2.5 text-[10px] text-slate-300 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-orange-300">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                Demo Roles Active
              </div>
              <p className="leading-snug text-slate-400">
                Frontend-only local simulation. Not secure authentication or live scale telemetry.
              </p>
              <button
                onClick={() => setCollapsed(true)}
                className="text-[10px] text-slate-300 underline hover:text-white cursor-pointer"
              >
                Collapse sidebar
              </button>
            </div>
          ) : (
            <button
              onClick={() => setCollapsed(false)}
              className="w-full py-1.5 rounded hover:bg-white/10 text-xs text-slate-300 cursor-pointer"
              title="Expand sidebar"
            >
              »
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="h-16 sticky top-0 z-30 bg-[var(--bg-surface)] border-b border-[var(--border-color)] px-4 lg:px-6 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg hover:bg-[var(--bg-subtle)] cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-[var(--text-muted)] truncate">
              <span>{currentBreadcrumb.group}</span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              <span className="font-semibold text-[var(--text-primary)] truncate">{currentBreadcrumb.page}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Search Trigger */}
            <button
              onClick={() => setSearchOpen(true)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)]/70 hover:bg-[var(--bg-subtle)] text-xs text-[var(--text-muted)] cursor-pointer"
              title="Search records"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Search tickets, vehicles...</span>
            </button>

            {/* Branch Selector */}
            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)]">
              <Building2 className="w-3.5 h-3.5 text-[#f97316]" />
              <select
                value={settings.activeBranchId}
                onChange={(e) => setActiveBranch(e.target.value)}
                aria-label="Select branch scope"
                className="text-xs font-medium bg-transparent text-[var(--text-primary)] focus:outline-none cursor-pointer"
              >
                <option value="ALL">All Branches</option>
                {db.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Role Switcher */}
            <select
              value={activeRole}
              onChange={(e) => handleRoleChange(e.target.value as RoleId)}
              aria-label="Demo role switcher"
              title="Demo roles — not secure authentication"
              className="text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-[#f97316]/40 bg-orange-50 dark:bg-orange-950/30 text-[#ea580c] dark:text-orange-300 cursor-pointer"
            >
              {ROLE_DEFINITIONS.map((r) => (
                <option key={r.id} value={r.id}>
                  Role: {r.shortLabel}
                </option>
              ))}
            </select>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((o) => !o)}
                className="relative p-2 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)] cursor-pointer"
                aria-label="Local alerts"
              >
                <Bell className="w-4 h-4" />
                {notifications.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#f97316]" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 wb-card shadow-2xl z-50 overflow-hidden">
                  <div className="px-3.5 py-2.5 border-b border-[var(--border-color)] flex items-center justify-between">
                    <span className="text-xs font-bold">Local Operational Alerts</span>
                    <button onClick={() => setNotifOpen(false)} className="text-[11px] text-[var(--text-muted)] cursor-pointer">Close</button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-color)]">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-xs text-[var(--text-muted)] text-center">All clear — no pending alerts.</div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          onClick={() => {
                            setNotifOpen(false);
                            navigate(n.to);
                          }}
                          className="w-full text-left px-3.5 py-2.5 hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                        >
                          <div className="text-xs font-semibold text-[var(--text-primary)]">{n.title}</div>
                          <div className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">{n.sub}</div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Theme Toggle */}
            <button
              onClick={toggleTheme}
              className="p-2 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)] cursor-pointer"
              aria-label="Toggle light/dark theme"
            >
              {settings.theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">{children}</main>

        {/* Subtle Footer */}
        <footer className="px-4 lg:px-6 py-3 border-t border-[var(--border-color)] text-[11px] text-[var(--text-muted)] flex flex-wrap items-center justify-between gap-2 no-print">
          <span>
            <strong className="text-[var(--text-secondary)]">LEO WeighBridge</strong> — {settings.tagline} • Demo data only (browser LocalStorage)
          </span>
          <a
            href={settings.officialWebsite}
            target="_blank"
            rel="noreferrer"
            className="hover:text-[#f97316] transition-colors"
          >
            Powered by Legendary One
          </a>
        </footer>
      </div>

      {/* Global Search Modal */}
      <Modal
        open={searchOpen}
        onClose={() => {
          setSearchOpen(false);
          setSearchQuery('');
        }}
        title="Global Record Search"
        subtitle="Search stored tickets, vehicles, customers and weighment slips"
      >
        <div className="space-y-4">
          <input
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Type ticket ID (WB-2612-001), vehicle (SIM-TIP-101), customer or slip..."
            className="w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm focus:border-[#f97316] focus:outline-none"
          />
          {searchQuery.trim() && (
            <div className="space-y-3 text-xs">
              {searchResults.tickets.length > 0 && (
                <div>
                  <div className="font-bold text-[var(--text-muted)] uppercase mb-1.5">Weighment Tickets</div>
                  <div className="space-y-1">
                    {searchResults.tickets.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => {
                          setSearchOpen(false);
                          navigate(`/second-reading?ticket=${t.id}`);
                        }}
                        className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-[var(--bg-subtle)] text-left cursor-pointer"
                      >
                        <span><strong>{t.ticketId}</strong> — {t.vehiclePlaceholder} ({t.customerAlias})</span>
                        <StatusBadge status={t.status} />
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {searchResults.vehicles.length > 0 && (
                <div>
                  <div className="font-bold text-[var(--text-muted)] uppercase mb-1.5">Vehicles</div>
                  <div className="space-y-1">
                    {searchResults.vehicles.map((v) => (
                      <button
                        key={v.id}
                        onClick={() => {
                          setSearchOpen(false);
                          navigate('/registry');
                        }}
                        className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-[var(--bg-subtle)] text-left cursor-pointer"
                      >
                        <span><strong>{v.vehiclePlaceholder}</strong> — {v.typeLabel} ({v.customerAlias})</span>
                        <StatusBadge status={v.active ? 'active' : 'inactive'} />
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {searchResults.slips.length > 0 && (
                <div>
                  <div className="font-bold text-[var(--text-muted)] uppercase mb-1.5">Slips</div>
                  <div className="space-y-1">
                    {searchResults.slips.map((s) => (
                      <button
                        key={s.id}
                        onClick={() => {
                          setSearchOpen(false);
                          navigate('/slips');
                        }}
                        className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-[var(--bg-subtle)] text-left cursor-pointer"
                      >
                        <span><strong>{s.slipNumber}</strong> ({s.ticketId}) — {s.invoiceReference}</span>
                        <StatusBadge status={s.printStatus} />
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {searchResults.tickets.length === 0 &&
                searchResults.vehicles.length === 0 &&
                searchResults.slips.length === 0 && (
                  <p className="text-center text-[var(--text-muted)] py-6">No matching local records found.</p>
                )}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
