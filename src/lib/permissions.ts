import type { ModuleKey, PermissionAction, RoleId } from '../types/domain';

export interface RoleDefinition {
  id: RoleId;
  label: string;
  shortLabel: string;
  description: string;
  badgeColor: string;
}

export const ROLE_DEFINITIONS: RoleDefinition[] = [
  {
    id: 'super_admin',
    label: 'Super Admin',
    shortLabel: 'Super Admin',
    description: 'Full cross-branch demo access, configuration, approvals, backup & reset.',
    badgeColor: 'bg-navy-900 text-white',
  },
  {
    id: 'business_admin',
    label: 'Business Admin',
    shortLabel: 'Admin',
    description: 'Manage branches, masters, approvals, billing, reports and operational settings.',
    badgeColor: 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300',
  },
  {
    id: 'supervisor',
    label: 'Supervisor',
    shortLabel: 'Supervisor',
    description: 'Review discrepancies, approve slips, authorize shift closures and adjustments.',
    badgeColor: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300',
  },
  {
    id: 'weighbridge_operator',
    label: 'Weighbridge Operator',
    shortLabel: 'Operator',
    description: 'Record first/second weighments, issue draft slips, view queue and shifts.',
    badgeColor: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  {
    id: 'gate_clerk',
    label: 'Gate Clerk',
    shortLabel: 'Gate Clerk',
    description: 'Register vehicles/customers and log initial weighment queue entries.',
    badgeColor: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  },
  {
    id: 'client_account_clerk',
    label: 'Client Account Clerk',
    shortLabel: 'Accounts',
    description: 'View slips, post customer ledger payments, reconcile balances and export reports.',
    badgeColor: 'bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300',
  },
  {
    id: 'employee',
    label: 'Employee (Read-Only)',
    shortLabel: 'Employee',
    description: 'View operational dashboard, queue status, slips and local assistant.',
    badgeColor: 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
  },
];

type Matrix = Record<RoleId, Record<ModuleKey, PermissionAction[]>>;

const ALL: PermissionAction[] = ['view', 'create', 'edit', 'approve', 'review', 'archive', 'export', 'configure'];

export const PERMISSIONS_MATRIX: Matrix = {
  super_admin: {
    dashboard: ALL,
    registry: ALL,
    queue: ALL,
    second_reading: ALL,
    slips: ALL,
    shifts: ALL,
    accounts: ALL,
    communications: ALL,
    assistant: ALL,
    settings: ALL,
  },
  business_admin: {
    dashboard: ['view', 'export'],
    registry: ['view', 'create', 'edit', 'archive', 'export'],
    queue: ['view', 'create', 'edit', 'archive', 'export'],
    second_reading: ['view', 'create', 'edit', 'review', 'approve', 'export'],
    slips: ['view', 'create', 'edit', 'review', 'approve', 'archive', 'export'],
    shifts: ['view', 'create', 'edit', 'review', 'approve', 'export'],
    accounts: ['view', 'create', 'edit', 'approve', 'export'],
    communications: ['view', 'create', 'edit', 'export'],
    assistant: ['view'],
    settings: ['view', 'edit', 'configure', 'export'],
  },
  supervisor: {
    dashboard: ['view', 'export'],
    registry: ['view', 'create', 'edit', 'export'],
    queue: ['view', 'create', 'edit', 'review', 'archive', 'export'],
    second_reading: ['view', 'create', 'edit', 'review', 'approve', 'export'],
    slips: ['view', 'create', 'review', 'approve', 'archive', 'export'],
    shifts: ['view', 'create', 'edit', 'review', 'approve', 'export'],
    accounts: ['view', 'export'],
    communications: ['view', 'create', 'edit'],
    assistant: ['view'],
    settings: ['view'],
  },
  weighbridge_operator: {
    dashboard: ['view'],
    registry: ['view', 'create'],
    queue: ['view', 'create', 'edit'],
    second_reading: ['view', 'create', 'edit'],
    slips: ['view', 'create', 'export'],
    shifts: ['view', 'create', 'edit'],
    accounts: ['view'],
    communications: ['view', 'create'],
    assistant: ['view'],
    settings: ['view'],
  },
  gate_clerk: {
    dashboard: ['view'],
    registry: ['view', 'create', 'edit'],
    queue: ['view', 'create', 'edit'],
    second_reading: ['view'],
    slips: ['view'],
    shifts: ['view'],
    accounts: [],
    communications: ['view', 'create'],
    assistant: ['view'],
    settings: [],
  },
  client_account_clerk: {
    dashboard: ['view', 'export'],
    registry: ['view', 'export'],
    queue: ['view'],
    second_reading: ['view'],
    slips: ['view', 'export'],
    shifts: ['view', 'export'],
    accounts: ['view', 'create', 'edit', 'export'],
    communications: ['view', 'create', 'edit'],
    assistant: ['view'],
    settings: [],
  },
  employee: {
    dashboard: ['view'],
    registry: ['view'],
    queue: ['view'],
    second_reading: ['view'],
    slips: ['view'],
    shifts: ['view'],
    accounts: ['view'],
    communications: ['view'],
    assistant: ['view'],
    settings: [],
  },
};

export function hasPermission(role: RoleId, module: ModuleKey, action: PermissionAction): boolean {
  const allowed = PERMISSIONS_MATRIX[role]?.[module] ?? [];
  return allowed.includes(action);
}

export function canAccessModule(role: RoleId, module: ModuleKey): boolean {
  return hasPermission(role, module, 'view');
}

export function getRoleLabel(role: RoleId): string {
  return ROLE_DEFINITIONS.find((r) => r.id === role)?.label ?? role;
}
